import { useEffect, useRef } from 'react';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  Cursor,
  Hand,
  Eraser,
  MagicWand,
  DotsThree,
  Trash,
  X,
  Plus,
  Minus,
  Scan,
  SquaresFour,
  Check,
} from '@phosphor-icons/react';
import { elements, rings, groups as fragments } from './graph.js';
import { ink } from './Structure';

const tools = {
  select: ['选择', '拖动原子或框选后移动', 'V'],
  pan: ['平移', '拖动画布，双指缩放'],
  erase: ['橡皮擦', '点按删除原子或化学键', 'E'],
  single: ['单键', '点按延伸，拖动连键，再点换键级', '1'],
  double: ['双键', '拖动画双键，点按已有键替换', '2'],
  triple: ['三键', '拖动画三键，点按已有键替换', '3'],
  up: ['实楔键', '从手性中心向外拖动，再点反向', '4'],
  down: ['虚楔键', '从手性中心向外拖动，再点反向', '5'],
  cross: ['交叉双键', '双键构型未指定'],
  chain: ['碳链', '拖动调整碳链长度', 'Z'],
  benzene: ['苯环', null, '6'],
  hexagon: ['六元环', null, '7'],
  pentagon: ['五元环', null, '8'],
  triangle: ['三元环'],
  square: ['四元环'],
  heptagon: ['七元环'],
  octagon: ['八元环'],
  plus: ['正电荷', '点按原子增加一个正电荷', '+'],
  minus: ['负电荷', '点按原子增加一个负电荷', '−'],
};
export const toolName = (tool) => tools[tool]?.[0] || fragments[tool]?.[0] || tool;
const edit = ['select', 'pan', 'erase'];
const bonds = ['single', 'double', 'triple', 'up', 'down', 'cross', 'chain'];
const cycles = ['benzene', 'pentagon', 'hexagon'];
const common = ['C', 'N', 'O', 'S', 'F', 'Cl', 'Br', 'I', 'P'];
const groups = [
  ['编辑', edit],
  ['化学键', bonds],
  ['环模板', Object.keys(rings)],
  ['元素和电荷', [...elements, 'plus', 'minus']],
];

function Glyph({ tool }) {
  if (tool in fragments) return <b>{tool.replace(/[23]/g, (n) => (n === '2' ? '₂' : '₃'))}</b>;
  if (elements.includes(tool)) return <b style={{ color: ink[tool] || '#23334f' }}>{tool}</b>;
  const Icon = { select: Cursor, pan: Hand, erase: Eraser, plus: Plus, minus: Minus }[tool];
  if (Icon) return <Icon weight="bold" size={19} />;
  const n = rings[tool];
  const points = (r) =>
    Array.from({ length: n }, (_, i) => {
      const t = ((i + (n === 4 ? 0.5 : 0)) * Math.PI * 2) / n - Math.PI / 2;
      return [12 + r * Math.cos(t), 12 + r * Math.sin(t)].join(',');
    });
  const inner = points(6);
  const lines = {
    single: 'M3 19L21 5',
    double: 'M2 17L19 4M5 20L22 7',
    triple: 'M2 15L17 3M4 18L20 6M7 21L22 9',
    cross: 'M2 15L22 9M6 21L18 3',
    chain: 'M2 16L9 8L15 15L22 7',
  };
  return (
    <svg
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {n ? (
        <>
          <polygon points={points(n === 4 ? 11.4 : 9.8).join(' ')} />
          {tool === 'benzene' &&
            [0, 2, 4].map((i) => <path key={i} strokeWidth="1.4" d={'M' + inner[i] + 'L' + inner[i + 1]} />)}
        </>
      ) : tool === 'up' ? (
        <polygon stroke="none" fill="currentColor" points="2,19 17,2 23,10 3,20" />
      ) : tool === 'down' ? (
        <path d="M3 19l.6.8 M6 15.7l1.6 2 M9 12.4l2.6 3.4 M12 9l3.6 4.8 M15 5.6l4.6 6.2 M18 2.5l5 6.8" />
      ) : (
        <path d={lines[tool]} />
      )}
    </svg>
  );
}

export function IconButton({ name, children, active, extra = '', ...props }) {
  return (
    <button
      type="button"
      title={name}
      aria-label={name}
      aria-pressed={active}
      className={'sk-btn ' + extra}
      {...props}
    >
      {children}
    </button>
  );
}

function Pick({ api, tool, full = false }) {
  const name = toolName(tool);
  const key = tools[tool]?.[2];
  return (
    <IconButton
      name={name}
      title={name + (key ? ' (' + key + ')' : '')}
      active={tool === api.tool}
      onClick={() => api.choose(tool)}
    >
      <Glyph tool={tool} />
      {full && !elements.includes(tool) && <span>{name}</span>}
    </IconButton>
  );
}
function Row({ api, items }) {
  return items.map((t) => <Pick key={t} api={api} tool={t} />);
}

export function History({ api, openGroups }) {
  return (
    <div className="sk-history">
      <IconButton name="撤销" onClick={api.undo} disabled={!api.canUndo}>
        <ArrowCounterClockwise size={20} weight="bold" />
      </IconButton>
      <IconButton name="重做" onClick={api.redo} disabled={!api.canRedo}>
        <ArrowClockwise size={20} weight="bold" />
      </IconButton>
      <i />
      <IconButton name="自动整理" onClick={api.clean} disabled={!api.g.atoms.length}>
        <MagicWand size={20} />
        <span>整理</span>
      </IconButton>
      <IconButton name="清空画布" onClick={api.reset} disabled={!api.g.atoms.length}>
        <Trash size={19} />
      </IconButton>
      <i />
      <IconButton name="常用基团" extra="sk-groups-open" active={api.tool in fragments} onClick={openGroups}>
        基团
      </IconButton>
    </div>
  );
}

export function Toolbar({ api, open }) {
  return (
    <div className="sk-bar" role="toolbar" aria-label="绘图工具">
      <div className="sk-large">
        <Row api={api} items={edit} />
        <i />
        <Row api={api} items={bonds} />
        <i />
        <Row api={api} items={cycles} />
        <IconButton name="全部工具" onClick={open}>
          <DotsThree size={24} weight="bold" />
        </IconButton>
      </div>
      <div className="sk-small">
        <Row api={api} items={['select', 'single', 'double', 'benzene', 'pentagon', 'hexagon', 'erase']} />
        <IconButton name="全部工具" extra="sk-more" onClick={open}>
          <SquaresFour size={21} weight="bold" />
        </IconButton>
      </div>
      <div className="sk-elements">
        <Row api={api} items={common} />
        <i />
        <Row api={api} items={['plus', 'minus']} />
        <IconButton name="更多元素" onClick={open}>
          <DotsThree size={23} weight="bold" />
        </IconButton>
      </div>
    </div>
  );
}

export function CanvasStatus({ api }) {
  const { tool, view, selected } = api;
  const tip =
    tools[tool]?.[1] ||
    (tool in fragments
      ? '点原子连接基团，拖动调整方向'
      : tool in rings
        ? '点空白处放置，点已有键稠合'
        : '点按替换原子，拖动添加支链');
  return (
    <div className="sk-status">
      {selected.length ? (
        <button onClick={api.deleteSelection} className="sk-delete">
          <Trash size={16} />
          删除选中 ({selected.length})
        </button>
      ) : (
        <div>
          <strong>{toolName(tool)}</strong>
          <span>{tip}</span>
        </div>
      )}
      <div className="sk-zoom">
        <IconButton name="缩小" onClick={() => api.zoom(0.8)}>
          <Minus size={16} weight="bold" />
        </IconButton>
        <button title="复位缩放" onClick={() => api.zoom(1 / view.k)}>
          {Math.round(view.k * 100)}%
        </button>
        <IconButton name="放大" onClick={() => api.zoom(1.25)}>
          <Plus size={16} weight="bold" />
        </IconButton>
        <i />
        <IconButton name="适应画布" onClick={api.fit}>
          <Scan size={18} weight="bold" />
        </IconButton>
      </div>
    </div>
  );
}

export function Palette({ api, panel, onClose }) {
  const dialog = useRef(null);
  const help = panel === 'help',
    groupMenu = panel === 'groups';
  const title = help ? '绘图指南' : groupMenu ? '常用基团' : '全部绘图工具';
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="sk-palette"
      aria-label={title}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div>
        <header>
          <h3>{title}</h3>
          <IconButton name="关闭" onClick={onClose}>
            <X size={19} />
          </IconButton>
        </header>
        {groupMenu ? (
          <section className="sk-groups">
            <p>点按原子连接基团，拖动可调整方向。放在空白处会从一个碳原子开始。</p>
            <div>
              {Object.keys(fragments).map((tool) => (
                <Pick
                  key={tool}
                  tool={tool}
                  full
                  api={{
                    ...api,
                    choose: (next) => {
                      api.choose(next);
                      onClose();
                    },
                  }}
                />
              ))}
            </div>
          </section>
        ) : help ? (
          <section className="sk-help">
            <h4>画骨架</h4>
            <p>
              点空白处起笔，点端点延伸碳链，拖到已有原子闭环。单键工具点按已有键可切换键级。按住 Alt
              自由调整长度和角度。
            </p>
            <h4>环和立体键</h4>
            <p>
              环模板点按已有键可稠合，拖动决定方向。楔形键从手性中心向外画，重复点按反转方向。双键两侧支链的位置决定顺反，构型未知可选交叉双键。
            </p>
            <h4>调整结构</h4>
            <p>
              用选择工具框选后拖动，或点击原子后拖动。双指缩放和平移，鼠标滚轮缩放，按住空格拖动画布。清空和整理都能撤销。
            </p>
            <h4>键盘快捷键</h4>
            {[
              ['1 / 2 / 3', '单键、双键、三键'],
              ['4 / 5', '实楔键、虚楔键'],
              ['6 / 7 / 8', '苯环、六元环、五元环'],
              ['V / E / Z', '选择、橡皮擦、碳链'],
              ['C N O S F · L R', '切换元素，L 为氯，R 为溴'],
              ['0 / Esc', '适应画布、返回单键'],
              ['Ctrl / ⌘ + Z', '撤销，配合 Shift 重做'],
              ['Ctrl / ⌘ + C 或 V', '复制或粘贴 SMILES（替换画布）'],
            ].map(([key, value]) => (
              <p key={key}>
                <kbd>{key}</kbd>
                {value}
              </p>
            ))}
            <p>鼠标悬停在原子或键上时，按元素或键级快捷键可直接替换。</p>
            <button className="sk-primary" onClick={onClose}>
              <Check />
              知道了
            </button>
          </section>
        ) : (
          groups.map(([title, items]) => (
            <section key={title}>
              <h4>{title}</h4>
              <div className={items.includes('plus') ? 'sk-pick-elements' : ''}>
                {items.map((t) => (
                  <Pick
                    key={t}
                    tool={t}
                    full
                    api={{
                      ...api,
                      choose: (next) => {
                        api.choose(next);
                        onClose();
                      },
                    }}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </dialog>
  );
}
