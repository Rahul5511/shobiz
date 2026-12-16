import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgageModal } from '../../../design-system';
import { SavingOverlayComponent } from './saving-overlay';

describe('Workspace saving overlay', () => {
  const originalShow = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
  beforeEach(() => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) { this.open = true; }),
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) { this.open = false; }),
    });
  });
  afterEach(() => {
    if (originalShow) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShow);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    if (originalClose) Object.defineProperty(HTMLDialogElement.prototype, 'close', originalClose);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  });

  it.each(['Saving user', 'Saving role'])('blocks dismissal during %s and releases on completion', async (heading) => {
    const fixture = TestBed.createComponent(SavingOverlayComponent);
    fixture.componentRef.setInput('heading', heading);
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(false);
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();
    expect(dialog.showModal).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-label')).toBe(heading);
    expect(dialog.querySelector('button')).toBeNull();
    expect(dialog.querySelector('[role="status"]')?.textContent).toContain('Please wait');
    const modal = fixture.debugElement.query(By.directive(NgageModal)).componentInstance as NgageModal;
    const dismiss = vi.fn();
    modal.closeRequested.subscribe(dismiss);
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(dismiss).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    dialog.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    const reverseTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    dialog.dispatchEvent(reverseTab);
    expect(reverseTab.defaultPrevented).toBe(true);
    fixture.componentRef.setInput('isOpen', false);
    await fixture.whenStable();
    expect(dialog.open).toBe(false);
    expect(dialog.close).toHaveBeenCalledTimes(1);
    // Failed requests can be retried and must block again.
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();
    expect(dialog.showModal).toHaveBeenCalledTimes(2);
    fixture.destroy();
    expect(dialog.open).toBe(false);
  });
});
