import {
  afterNextRender,
  Directive,
  ElementRef,
  inject,
  Injector,
  input,
  effect,
} from '@angular/core';

/** Reveal newly rendered feedback after Angular has updated the page. */
@Directive({ selector: '[ngageRevealFeedback]', standalone: true, host: { tabindex: '-1' } })
export class NgageRevealFeedback {
  readonly ngageRevealFeedback = input<unknown>();
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    effect(() => {
      this.ngageRevealFeedback();
      afterNextRender(
        () => {
          const element = this.element.nativeElement;
          if (!element.isConnected) return;
          element.focus({ preventScroll: true });
          element.scrollIntoView?.({ block: 'center', behavior: 'instant' });
        },
        { injector: this.injector },
      );
    });
  }
}
