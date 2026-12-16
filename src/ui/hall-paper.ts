// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
export const octets = (mac: string) => mac.toUpperCase().split(':').map(o => o.split('').join(' ')).join(', ');

export function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '', cls = '') {
  const el = parent.ownerDocument.createElement(tag);
  el.className = cls;
  el.textContent = text;
  parent.append(el);
  return el;
}

export function detail(parent: HTMLElement, title: string) {
  const paper = add(parent,'details');
  add(paper,'summary',title);
  return paper;
}

export function log(parent: HTMLElement, rows: [string,string | number][]) {
  const dl = add(parent,'dl');
  for (const [label,value] of rows) {
    add(dl,'dt',label);
    add(dl,'dd',String(value));
  }
}

// Retain cell associations when printed rows fold into columns at large text.
export function table(parent: HTMLElement, label: string, labels: string[], rows: string[][]) {
  const el = add(parent,'table');
  el.setAttribute('role','table');
  el.setAttribute('aria-label',label);
  const head = add(el,'thead');
  head.setAttribute('role','rowgroup');
  const tr = add(head,'tr');
  tr.setAttribute('role','row');
  for (const text of labels) {
    const th = add(tr,'th',text);
    th.scope = 'col';
    th.setAttribute('role','columnheader');
  }
  const body = add(el,'tbody');
  body.setAttribute('role','rowgroup');
  for (const [name,...fields] of rows) {
    const row = add(body,'tr');
    row.setAttribute('role','row');
    const th = add(row,'th',name);
    th.scope = 'row';
    th.setAttribute('role','rowheader');
    for (const [i,value] of fields.entries()) {
      const cell = add(row,'td');
      cell.setAttribute('role','cell');
      add(cell,'span',labels[i+1],'hall-column').setAttribute('aria-hidden','true');
      add(cell,'span',value);
    }
  }
}
