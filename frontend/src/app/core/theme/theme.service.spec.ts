import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

const themeStorageKey = 'hiretrack.theme';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.removeItem(themeStorageKey);
    document.documentElement.setAttribute('data-theme', 'light');
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(themeStorageKey);
    document.documentElement.setAttribute('data-theme', 'light');
  });

  it('uses Light Mode by default', () => {
    const service = TestBed.inject(ThemeService);

    expect(service.theme()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('restores a saved Dark Mode preference', () => {
    localStorage.setItem(themeStorageKey, 'dark');

    const service = TestBed.inject(ThemeService);

    expect(service.theme()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('updates the root theme and persists each toggle', () => {
    const service = TestBed.inject(ThemeService);

    service.toggleTheme();

    expect(service.theme()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(themeStorageKey)).toBe('dark');

    service.toggleTheme();

    expect(service.theme()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem(themeStorageKey)).toBe('light');
  });

  it('treats an unknown saved value as Light Mode', () => {
    localStorage.setItem(themeStorageKey, 'system');

    const service = TestBed.inject(ThemeService);

    expect(service.theme()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});
