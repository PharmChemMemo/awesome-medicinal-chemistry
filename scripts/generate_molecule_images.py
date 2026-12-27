#!/usr/bin/env python3
"""
药物分子教科书风格图像生成器

使用 RDKit 从 SMILES 生成专业的化学结构图像。
- 数据源: src/data.json，保留成盐离子，省略结晶水
- 生成高质量 SVG 图像
"""

import json
import sys
from pathlib import Path

from structure_smiles import without_water

try:
    from rdkit import Chem
    from rdkit.Chem import AllChem, rdDepictor
    from rdkit.Chem.Draw import rdMolDraw2D
except ImportError:
    print("错误: 请先安装 RDKit")
    print("运行: pip install rdkit")
    sys.exit(1)

# 路径配置
SCRIPT_DIR = Path(__file__).parent
PROJECT_DIR = SCRIPT_DIR.parent
DATA_FILE = PROJECT_DIR / "src" / "data.json"
OUTPUT_DIR = PROJECT_DIR / "public" / "assets" / "images"

# -----------------------------------------------------------------------------

def render_molecule_svg(smiles, output_path, width=400, height=400):
    """
    使用 RDKit 渲染教科书风格的分子 SVG
    """
    try:
        mol = Chem.MolFromSmiles(smiles)
        if mol is None:
            return False
        
        # 清除现有构象并重新生成 2D 坐标（确保整洁）
        AllChem.Compute2DCoords(mol)
        
        # 创建绘图器
        drawer = rdMolDraw2D.MolDraw2DSVG(width, height)
        
        # 优先使用 CoordGen (Schrodinger) 算法，这对大环（如红霉素）的圆形布局支持更好
        if hasattr(rdDepictor, 'SetPreferCoordGen'):
            rdDepictor.SetPreferCoordGen(True)

        # 教科书风格选项
        opts = drawer.drawOptions()
        opts.bondLineWidth = 2.5           # 加粗键线
        opts.minFontSize = 16              # 增大字体
        opts.maxFontSize = 24
        opts.additionalAtomLabelPadding = 0.15
        # Keep wedge/dash bonds and E/Z labels, without giving away R/S.
        opts.addStereoAnnotation = False
        Chem.AddStereoAnnotations(mol, absLabel="", orLabel="", andLabel="",
                                  cipLabel="", bondLabel="({cip})")
        opts.addAtomIndices = False
        opts.padding = 0.05
        # 自定义原子颜色 (教科书风格)
        atom_colors = {
            8: (0.9, 0.1, 0.1),   # O: 红色
            7: (0.1, 0.1, 0.9),   # N: 蓝色
            17: (0.1, 0.8, 0.1),  # Cl: 浅绿色
            16: (0.9, 0.6, 0.1),  # S: 橙色
            9: (0.2, 0.9, 0.4),   # F: 亮绿色
            15: (0.6, 0.1, 0.8),  # P: 紫色
            11: (0.5, 0.0, 0.5)   # Na: Purple/Dark (add specifically if visible)
        }
        
        # 应用颜色 (使用 setAtomPalette 确保生效)
        opts.setAtomPalette(atom_colors)

        # 绘制
        drawer.DrawMolecule(mol)
        drawer.FinishDrawing()
        
        # 保存
        svg_text = drawer.GetDrawingText()
        svg_path = output_path.with_suffix('.svg')
        with open(svg_path, 'w', encoding='utf-8') as f:
            f.write(svg_text)
            
        return True
    except Exception as e:
        print(f"渲染错误 {output_path.name}: {e}")
        return False


def main():
    print("=" * 60)
    print("药物分子图像生成器")
    print("=" * 60)
    
    if not DATA_FILE.exists():
        print(f"找不到数据文件: {DATA_FILE}")
        return
    
    with open(DATA_FILE, 'r', encoding='utf-8') as f:
        drugs = json.load(f)
    
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    
    count = 0
    updated_count = 0
    
    for i, drug in enumerate(drugs):
        en_name = drug.get("en", "").strip()
        cn_name = drug.get("cn", "")
        drug_id = Path(drug.get("image", "")).stem or drug.get("id")
        smiles = without_water(drug.get("smiles", ""))
        if not drug_id or not smiles:
            print(f"[{i+1}] 跳过 (无数据): {cn_name} | {en_name}")
            continue

        output_filename = f"{drug_id}.svg"
        output_path = OUTPUT_DIR / output_filename
        
        print(f"[{i+1}] 生成: {cn_name} -> {str(smiles)[:30]}...")
        if render_molecule_svg(smiles, output_path):
            drug["image"] = f"/assets/images/{output_filename}"
            drug["smiles"] = smiles # 确保 data.json 也保存了最新的 SMILES
            count += 1
            updated_count += 1
        else:
            print(f"   -> 失败!")

    # 保存结果
    if updated_count > 0:
        with open(DATA_FILE, 'w', encoding='utf-8') as f:
            json.dump(drugs, f, ensure_ascii=False, indent=2)
        print(f"\n成功更新了 {updated_count} 个药物的图像和数据！")
    else:
        print("\n没有更变。")

if __name__ == "__main__":
    main()
