export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

export class InputHandler {
  private state: InputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
  };

  constructor() {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));

    // Reset all keys when window loses focus
    window.addEventListener('blur', () => this.resetAll());
  }

  private onKey(e: KeyboardEvent, pressed: boolean) {
    // Don't capture keys when typing in input fields
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.state.forward = pressed;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.state.backward = pressed;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.state.left = pressed;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.state.right = pressed;
        break;
      default:
        return; // don't prevent default for other keys
    }
    e.preventDefault();
  }

  private resetAll() {
    this.state.forward = false;
    this.state.backward = false;
    this.state.left = false;
    this.state.right = false;
  }

  getState(): Readonly<InputState> {
    return this.state;
  }
}
