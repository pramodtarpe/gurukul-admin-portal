import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { CreatedTimeComponent } from './created-time.component';

describe('CreatedTimeComponent', () => {
  it('updates the age while the page stays open and stops the timer when destroyed', fakeAsync(() => {
    const fixture = TestBed.createComponent(CreatedTimeComponent);
    fixture.componentRef.setInput('seconds', Math.floor(Date.now() / 1000) - 5);
    fixture.detectChanges();
    const age: HTMLElement = fixture.nativeElement.querySelector('.time-ago');
    expect(age.textContent).toContain('Just now');
    tick(60_000);
    fixture.detectChanges();
    expect(age.textContent).toContain('1 minute ago');
    fixture.destroy();
  }));

  it('never displays zero years near a year or formats an invalid date', () => {
    const fixture = TestBed.createComponent(CreatedTimeComponent);
    fixture.componentRef.setInput('seconds', Math.floor(Date.now() / 1000) - 362 * 86400);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('12 months ago');
    fixture.componentRef.setInput('seconds', NaN);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Date unavailable');
  });
});
