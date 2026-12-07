import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgageRevealFeedback } from './reveal-feedback';
import { NgageFieldError } from './field-feedback';

@Component({
  imports: [NgageRevealFeedback, NgageFieldError],
  template: `
    @if (message()) {
      <section [ngageRevealFeedback]="message() + attempt()">{{ message() }}</section>
    }
    <div [ngageFieldError]="message()" #feedback="ngageFieldError">
      <input aria-label="Name" aria-describedby="help" />
      @if (message()) {
        <p [id]="feedback.errorId">{{ message() }}</p>
      }
    </div>
  `,
})
class FeedbackHost {
  message = signal('');
  attempt = signal(0);
}

describe('Feedback visibility', () => {
  it('reveals and focuses feedback again when an action repeats the same error', async () => {
    const fixture = TestBed.createComponent(FeedbackHost);
    await fixture.whenStable();
    fixture.componentInstance.message.set('Name is required.');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const summary = root.querySelector('section')!;
    const scroll = vi.fn();
    summary.scrollIntoView = scroll;
    expect(document.activeElement).toBe(summary);
    const input = root.querySelector('input')!;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const errorId = root.querySelector('p')!.id;
    expect(input.getAttribute('aria-describedby')).toBe('help ' + errorId);
    input.focus();
    fixture.componentInstance.attempt.update((value) => value + 1);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(summary);
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'instant' });
    fixture.componentInstance.message.set('');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(input.getAttribute('aria-describedby')).toBe('help');
  });
});
