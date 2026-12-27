// Older installations, backups and exam drafts used a single on/off flag.
export function imageOptions(value) {
  if (typeof value === 'boolean') return { monochrome: value, randomRotation: value };
  if (typeof value?.monochrome !== 'boolean' || typeof value?.randomRotation !== 'boolean') return null;
  return { monochrome: value.monochrome, randomRotation: value.randomRotation };
}

export function pickRotation(enabled) {
  return enabled ? Math.floor(Math.random() * 4) * 90 : 0;
}

export function structureImage(image, rotation, monochrome) {
  const path = monochrome ? image.replace(/\/(images(?:_non_med)?)\//, '/$1_mono/') : image;
  return rotation ? path.replace(/\.svg$/, `_r${rotation}.svg`) : path;
}
