#!/usr/bin/env python3
"""
药物分子单色图像生成器 (拟真考试模式)

生成全黑色的分子结构图像，模拟试卷上的印刷效果。
- 所有原子（包括杂原子 O, N, S, Cl 等）都使用黑色
- 为每个分子生成 4 个旋转角度版本 (0°, 90°, 180°, 270°)
- 分别输出到 images_mono 和 images_non_med_mono 目录
"""

import json
import math
import sys
from pathlib import Path

from structure_smiles import without_water

try:
    from rdkit import Chem
    from rdkit.Chem import AllChem, rdDepictor
    from rdkit.Chem.Draw import rdMolDraw2D
    from rdkit.Geometry import Point3D
except ImportError:
    print("错误: 请先安装 RDKit")
    print("运行: pip install rdkit")
    sys.exit(1)

# 路径配置
SCRIPT_DIR = Path(__file__).parent
PROJECT_DIR = SCRIPT_DIR.parent
DATA_FILE = PROJECT_DIR / "src" / "data.json"
NON_MED_DATA_FILE = PROJECT_DIR / "src" / "非药化专业.json"
OUTPUT_DIR = PROJECT_DIR / "public" / "assets" / "images_mono"

# 旋转角度列表
ROTATION_ANGLES = [0, 90, 180, 270]

# -----------------------------------------------------------------------------

def rotate_mol_2d(mol, angle_degrees):
    """
    旋转分子的2D坐标
    angle_degrees: 旋转角度（度数）
    """
    if mol.GetNumConformers() == 0:
        AllChem.Compute2DCoords(mol)
    
    conf = mol.GetConformer()
    angle_rad = math.radians(angle_degrees)
    cos_a = math.cos(angle_rad)
    sin_a = math.sin(angle_rad)
    
    # 计算中心点
    center_x = sum(conf.GetAtomPosition(i).x for i in range(mol.GetNumAtoms())) / mol.GetNumAtoms()
    center_y = sum(conf.GetAtomPosition(i).y for i in range(mol.GetNumAtoms())) / mol.GetNumAtoms()
    
    # 旋转每个原子坐标
    for i in range(mol.GetNumAtoms()):
        pos = conf.GetAtomPosition(i)
        # 相对于中心的坐标
        dx = pos.x - center_x
        dy = pos.y - center_y
        # 旋转
        new_x = dx * cos_a - dy * sin_a + center_x
        new_y = dx * sin_a + dy * cos_a + center_y
        conf.SetAtomPosition(i, Point3D(new_x, new_y, 0))
    
    return mol


def render_molecule_svg_monochrome(smiles, output_path, width=400, height=400, rotation=0):
    """
    渲染单色（全黑）分子 SVG - 模拟试卷印刷效果
    rotation: 旋转角度（0, 90, 180, 270）
    """
    try:
        mol = Chem.MolFromSmiles(smiles)
        if mol is None:
            return False
        
        # 优先使用 CoordGen 算法
        if hasattr(rdDepictor, 'SetPreferCoordGen'):
            rdDepictor.SetPreferCoordGen(True)

        AllChem.Compute2DCoords(mol)
        
        # 应用旋转
        if rotation != 0:
            mol = rotate_mol_2d(mol, rotation)
        
        drawer = rdMolDraw2D.MolDraw2DSVG(width, height)
        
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
        
        # 所有原子都使用黑色
        BLACK = (0, 0, 0)
        atom_colors = {
            6: BLACK, 8: BLACK, 7: BLACK, 17: BLACK,
            16: BLACK, 9: BLACK, 15: BLACK, 35: BLACK, 53: BLACK,
            11: BLACK # Na also Black
        }
        opts.setAtomPalette(atom_colors)

        drawer.DrawMolecule(mol)
        drawer.FinishDrawing()
        
        svg_text = drawer.GetDrawingText()
        svg_path = output_path.with_suffix('.svg')
        with open(svg_path, 'w', encoding='utf-8') as f:
            f.write(svg_text)
            
        return True
    except Exception as e:
        print(f"渲染错误 {output_path.name}: {e}")
        return False


def process_data_file(data_file):
    """处理单个数据文件"""
    if not data_file.exists():
        print(f"找不到数据文件: {data_file}")
        return 0
    
    with open(data_file, 'r', encoding='utf-8') as f:
        drugs = json.load(f)
    
    count = 0
    
    output_dir = OUTPUT_DIR if data_file == DATA_FILE else OUTPUT_DIR.with_name("images_non_med_mono")
    output_dir.mkdir(parents=True, exist_ok=True)

    for i, drug in enumerate(drugs):
        en_name = drug.get("en", "").strip()
        cn_name = drug.get("cn", "")
        drug_id = Path(drug.get("image", "")).stem or drug.get("id")
        smiles = without_water(drug.get("smiles", ""))
        if not drug_id or not smiles:
            print(f"[{i+1}] 跳过 (无数据): {cn_name} | {en_name}")
            continue

        # 为每个旋转角度生成图像
        for angle in ROTATION_ANGLES:
            if angle == 0:
                output_filename = f"{drug_id}.svg"
            else:
                output_filename = f"{drug_id}_r{angle}.svg"
            
            output_path = output_dir / output_filename
            
            if render_molecule_svg_monochrome(smiles, output_path, rotation=angle):
                if angle == 0:
                    print(f"[{i+1}] 生成: {cn_name}")
                count += 1
            else:
                print(f"   -> 失败! ({angle}°)")
    
    return count


def main():
    print("=" * 60)
    print("药物分子单色图像生成器 (拟真考试模式)")
    print("每个分子生成 4 个旋转角度版本")
    print("=" * 60)
    
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    
    total_count = 0
    
    # 处理药化专业数据
    print("\n--- 处理药化专业数据 ---")
    total_count += process_data_file(DATA_FILE)
    
    # 处理非药化专业数据
    print("\n--- 处理非药化专业数据 ---")
    total_count += process_data_file(NON_MED_DATA_FILE)
    
    print(f"\n{'=' * 60}")
    print(f"完成！共生成 {total_count} 个单色分子图像")
    print(f"(每个分子 4 个角度)")
    print(f"输出目录: {OUTPUT_DIR.parent}")

if __name__ == "__main__":
    main()
