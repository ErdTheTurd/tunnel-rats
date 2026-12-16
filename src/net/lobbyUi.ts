import { PEER_SCARF } from '../render/peerSprites';
import { CODE_LENGTH, MAX_PLAYERS, MIN_TO_START } from './config';
import { defaultName, normalizeCode, sanitizeName } from './codes';
import type { GameOptions } from '../game/types';
import type { CoopSession } from './session';

type Form = 'menu' | 'join';

/**
 * The title-screen choice: SOLO, HOST CO-OP, JOIN CO-OP, and the lobby once a room is open.
 * Plain DOM over the canvas. Its events never reach the game, so typing a name cannot start a run.
 */
export class LobbyUi {
  private readonly root: HTMLDivElement;
  private form: Form = 'menu';
  private nameValue = defaultName();
  private codeValue = '';
  private lastKey = '';

  constructor(
    parent: HTMLElement,
    private readonly session: () => CoopSession,
    private readonly makeSession: (name: string) => CoopSession,
    private readonly onSolo: () => void,
    private readonly options: () => GameOptions,
  ) {
    this.root = document.createElement('div');
    this.root.id = 'coop-ui';
    this.root.hidden = true;
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'click', 'keydown', 'keyup', 'touchstart', 'touchend', 'wheel']) {
      this.root.addEventListener(t, (e) => e.stopPropagation());
    }
    parent.appendChild(this.root);
  }

  private get s(): CoopSession {
    return this.session();
  }

  /** Call every frame; redraws only when something changed. */
  update(mode: string, cardOpen: boolean): void {
    const show = mode === 'title' && !cardOpen;
    if (this.root.hidden === show) this.root.hidden = !show;
    if (!show) return;
    const s = this.s;
    const o = this.options();
    const key = [this.form, s.phase, s.message, s.code, s.roster.map((r) => r.id + r.name).join(','), s.isHost, o.layout, o.enemies].join('|');
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.render();
    }
  }

  refresh(): void {
    this.lastKey = '';
  }

  private el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  private button(label: string, cls: string, fn: () => void, disabled = false): HTMLButtonElement {
    const b = this.el('button', `coop-btn ${cls}`, label);
    b.type = 'button';
    b.disabled = disabled;
    b.addEventListener('click', fn);
    return b;
  }

  private nameInput(): HTMLLabelElement {
    const row = this.el('label', 'coop-field');
    row.append(this.el('span', 'coop-label', 'NAME'));
    const input = this.el('input', 'coop-input coop-name');
    input.maxLength = 10;
    input.value = this.nameValue;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-label', 'Nickname');
    input.addEventListener('input', () => {
      const clean = sanitizeName(input.value.toUpperCase());
      this.nameValue = clean;
      if (input.value !== clean && clean.length) input.value = clean;
    });
    row.append(input);
    return row;
  }

  /** The two mode switches. In a room only the host can flip them, and they apply to everyone. */
  private switches(editable: boolean): HTMLDivElement {
    const o = this.options();
    const row = this.el('div', 'coop-row coop-switches');
    const layout = this.button(`LAYOUT: ${o.layout === 'normal' ? 'NORMAL' : 'NON-EUCLID'}`, `coop-switch ${o.layout === 'twisted' ? 'coop-on' : ''}`, () => {
      o.layout = o.layout === 'normal' ? 'twisted' : 'normal';
      this.refresh();
    }, !editable);
    layout.dataset.switch = 'layout';
    layout.title = 'Non-Euclidean: tunnels join up in ways the plan does not allow.';
    const enemies = this.button(`ENEMIES: ${o.enemies ? 'ON' : 'OFF'}`, `coop-switch ${o.enemies ? '' : 'coop-on'}`, () => {
      o.enemies = !o.enemies;
      this.refresh();
    }, !editable);
    enemies.dataset.switch = 'enemies';
    enemies.title = 'Off: no enemies. Traps stay.';
    row.append(layout, enemies);
    return row;
  }

  private render(): void {
    const s = this.s;
    const r = this.root;
    r.replaceChildren();
    const box = this.el('div', 'coop-box');
    r.append(box);

    if (s.phase === 'off' || s.phase === 'error') {
      if (s.phase === 'error') box.append(this.el('div', 'coop-msg coop-bad', s.message));
      const name = this.nameInput();
      box.append(name);
      box.append(this.switches(true));
      const row = this.el('div', 'coop-row');
      row.append(
        this.button('SOLO', 'coop-solo', () => this.onSolo()),
        this.button('HOST CO-OP', '', () => this.open(true)),
        this.button('JOIN CO-OP', this.form === 'join' ? 'coop-on' : '', () => {
          this.form = this.form === 'join' ? 'menu' : 'join';
          this.refresh();
        }),
      );
      box.append(row);
      if (this.form === 'join') {
        const jr = this.el('label', 'coop-field');
        jr.append(this.el('span', 'coop-label', 'CODE'));
        const input = this.el('input', 'coop-input coop-code');
        input.maxLength = CODE_LENGTH;
        input.value = this.codeValue;
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.setAttribute('aria-label', 'Room code');
        const go = (): void => this.open(false);
        input.addEventListener('input', () => {
          this.codeValue = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
          input.value = this.codeValue;
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') go();
        });
        jr.append(input, this.button('GO', 'coop-go', go));
        box.append(jr);
        setTimeout(() => input.focus(), 0);
      }
      return;
    }

    box.append(this.el('div', 'coop-head', s.isHost ? 'ROOM' : 'JOINED'));
    box.append(this.el('div', 'coop-codebig', s.code));
    const list = this.el('ul', 'coop-roster');
    s.roster.slice(0, MAX_PLAYERS).forEach((p, i) => {
      const li = this.el('li', 'coop-player');
      const sw = this.el('i', 'coop-swatch');
      sw.style.background = PEER_SCARF[i % 4]![0];
      li.append(sw, this.el('span', '', p.name + (p.id === s.id ? ' (YOU)' : '') + (p.host ? '  HOST' : '')));
      list.append(li);
    });
    box.append(list);
    if (s.isHost) box.append(this.switches(true));
    else box.append(this.el('div', 'coop-msg', 'HOST SETS LAYOUT AND ENEMIES.'));
    const enough = s.roster.length >= MIN_TO_START;
    box.append(this.el('div', 'coop-msg', s.phase === 'connecting' ? 'CONNECTING.' : s.isHost && !enough ? 'NEED ONE MORE.' : s.message));
    const row = this.el('div', 'coop-row');
    if (s.isHost) row.append(this.button('START', 'coop-solo', () => s.start(this.options()), !enough || s.phase !== 'lobby'));
    row.append(this.button('LEAVE', '', () => this.leave()));
    box.append(row);
  }

  private open(host: boolean): void {
    const name = sanitizeName(this.nameValue) || defaultName();
    this.nameValue = name;
    const s = this.makeSession(name);
    if (host) s.host();
    else if (!s.join(normalizeCode(this.codeValue) || this.codeValue)) return;
    this.form = 'menu';
    this.refresh();
  }

  private leave(): void {
    this.s.leave();
    this.form = 'menu';
    this.refresh();
  }
}
