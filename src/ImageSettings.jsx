import React, { useEffect, useRef, useState } from 'react';
import { CaretDown, Exam } from '@phosphor-icons/react';

const choices = [
  ['monochrome', '黑白图像', '隐藏元素颜色'],
  ['randomRotation', '随机旋转', '每题固定一个方向，元素符号保持正向'],
];

export function ImageSettings({ value, onChange }) {
  return (
    <div className="divide-y divide-teal-100">
      {choices.map(([key, label, hint]) => (
        <label key={key} className="flex min-h-12 items-center justify-between gap-3 py-3 cursor-pointer">
          <span>
            <span className="block font-bold text-sm text-neutral-800">{label}</span>
            <span className="block text-xs text-neutral-500 mt-0.5">{hint}</span>
          </span>
          <input type="checkbox" role="switch" aria-label={label} checked={value[key]}
            onChange={e => onChange({ ...value, [key]: e.target.checked })}
            className="shrink-0 appearance-none w-11 h-6 rounded-full bg-neutral-300 checked:bg-teal-600 cursor-pointer
              before:block before:w-5 before:h-5 before:rounded-full before:bg-white before:shadow-sm before:transition-transform
              before:translate-x-0.5 checked:before:translate-x-[22px] focus-visible:outline-teal-600" />
        </label>
      ))}
    </div>
  );
}

export function ImageMenu({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const menu = useRef(null);
  const trigger = useRef(null);
  const active = value.monochrome || value.randomRotation;

  useEffect(() => {
    if (!open) return;
    const dismiss = e => {
      if (!menu.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);

  return (
    <div className="relative" ref={menu} onKeyDown={e => {
      if (open && e.key === 'Escape') {
        setOpen(false);
        trigger.current.focus();
      }
    }}>
      <button ref={trigger} type="button" aria-expanded={open} aria-controls="image-settings"
        onClick={() => setOpen(!open)}
        className={`flex min-h-9 sm:min-h-10 items-center gap-1 px-1.5 sm:px-3 rounded-lg text-xs sm:text-sm font-medium border whitespace-nowrap
          ${active ? 'bg-teal-100 text-teal-900 border-teal-300' : 'bg-white/70 text-neutral-600 border-neutral-200'}`}>
        <Exam size={20} className="hidden min-[370px]:block" weight={active ? 'fill' : 'regular'} />
        拟真模式
        <CaretDown weight="bold" className={open ? 'rotate-180' : ''} />
      </button>
      {open && (
        <div id="image-settings" className="fixed right-3 top-12 sm:absolute sm:right-0 sm:top-full z-40 mt-2 w-72 max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto bg-white px-4 rounded-xl shadow-md border border-neutral-200">
          <ImageSettings value={value} onChange={onChange} />
        </div>
      )}
    </div>
  );
}
