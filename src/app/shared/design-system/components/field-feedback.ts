import {
  afterNextRender,
  Directive,
  ElementRef,
  inject,
  Injector,
  input,
  effect,
} from '@angular/core';

let nextErrorId = 0;

@Directive({
  selector: '[ngageFieldError]',
  standalone: true,
  exportAs: 'ngageFieldError',
  host: {
    '[attr.role]': 'ngageFieldError() ? "group" : null',
    '[attr.aria-describedby]': 'ngageFieldError() ? errorId : null',
  },
})
export class NgageFieldError {
  readonly ngageFieldError = input('');
  readonly errorId = `ngage-field-error-${++nextErrorId}`;
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    effect(() => {
      const error = this.ngageFieldError();
      afterNextRender(
        () => {
          const controls = this.element.nativeElement.querySelectorAll('input, select, textarea');
          if (controls.length !== 1) return;
          const control = controls[0];
          const descriptions = (control.getAttribute('aria-describedby') || '')
            .split(' ')
            .filter(Boolean)
            .filter((id) => id !== this.errorId);
          if (error) descriptions.push(this.errorId);
          if (descriptions.length) control.setAttribute('aria-describedby', descriptions.join(' '));
          else control.removeAttribute('aria-describedby');
          if (error) control.setAttribute('aria-invalid', 'true');
          else control.removeAttribute('aria-invalid');
        },
        { injector: this.injector },
      );
    });
  }
}
