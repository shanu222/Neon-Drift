export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(id: string, label: string, className = 'btn'): HTMLButtonElement {
  const node = el('button', className, label);
  node.type = 'button';
  node.id = id;
  return node;
}

export function field(labelText: string, control: HTMLElement): HTMLLabelElement {
  const label = el('label', 'field');
  label.append(el('span', 'field-label', labelText), control);
  return label;
}
