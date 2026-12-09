// iOS 18+ Safari gives haptic feedback when a switch-style checkbox is toggled via its label.
// It's the only haptics hook available to web apps; elsewhere this is a harmless no-op.
let label: HTMLLabelElement | null = null;

export function haptic(): void {
  if (typeof document === 'undefined') return;
  if (!label) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.id = 'haptic-switch';
    input.style.display = 'none';
    label = document.createElement('label');
    label.htmlFor = input.id;
    label.style.display = 'none';
    document.body.append(input, label);
  }
  label.click();
}
