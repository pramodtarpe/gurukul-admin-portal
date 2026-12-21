import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { StatTileComponent } from './stat-tile.component';

describe('StatTileComponent', () => {
  let fixture: ComponentFixture<StatTileComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [StatTileComponent], providers: [provideRouter([])] });
    fixture = TestBed.createComponent(StatTileComponent);
    fixture.componentRef.setInput('label', 'Total users');
    fixture.componentRef.setInput('artwork', 'users');
    fixture.componentRef.setInput('action', 'Manage users');
    fixture.componentRef.setInput('link', '/users');
  });

  it('keeps the link usable while loading and shows the formatted count when ready', () => {
    fixture.componentRef.setInput('isLoading', true);
    fixture.detectChanges();
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a');
    expect(link.getAttribute('href')).toBe('/users');
    expect(link.querySelector('strong')).toBeNull();
    expect(link.textContent).toContain('Total users');
    fixture.componentRef.setInput('value', 105600);
    fixture.componentRef.setInput('isLoading', false);
    fixture.detectChanges();
    expect(link.querySelector('strong')?.textContent).toBe('1,05,600');
    expect(link.querySelector('img')?.alt).toBe('');
  });
});
