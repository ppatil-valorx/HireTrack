import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmationDialog } from './confirmation-dialog';

describe('ConfirmationDialog', () => {
  it('emits cancel and confirm actions', () => {
    TestBed.configureTestingModule({ imports: [ConfirmationDialog] });
    const fixture: ComponentFixture<ConfirmationDialog> =
      TestBed.createComponent(ConfirmationDialog);
    fixture.componentRef.setInput('title', 'Delete job permanently?');
    fixture.componentRef.setInput('message', 'This action cannot be undone.');
    fixture.componentRef.setInput('confirmLabel', 'Delete job');
    let cancelCount = 0;
    let confirmCount = 0;
    fixture.componentInstance.cancel.subscribe(() => cancelCount++);
    fixture.componentInstance.confirm.subscribe(() => confirmCount++);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    compiled.querySelector<HTMLButtonElement>('.confirmation-cancel-button')?.click();
    compiled.querySelector<HTMLButtonElement>('.confirmation-destructive-button')?.click();

    expect(cancelCount).toBe(1);
    expect(confirmCount).toBe(1);
    fixture.destroy();
  });
});
