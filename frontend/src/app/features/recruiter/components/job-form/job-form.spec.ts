import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { JobService } from '../../../jobs/job.service';
import { JobForm } from './job-form';

describe('JobForm', () => {
  let fixture: ComponentFixture<JobForm>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JobForm],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: () => null,
              },
              routeConfig: { path: 'jobs/new' },
            },
          },
        },
        {
          provide: JobService,
          useValue: {
            createRecruiterJob: () => of({}),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(JobForm);
    fixture.detectChanges();
  });

  it('starts in create mode and marks invalid fields touched', () => {
    expect(fixture.componentInstance.isEdit()).toBe(false);
    fixture.componentInstance.saveJob();
    fixture.detectChanges();

    expect(fixture.componentInstance.jobForm.controls.title.touched).toBe(true);
  });

  it('places the visible skill label above the input and Add skill row', () => {
    const rootElement = fixture.nativeElement as HTMLElement;
    const label = rootElement.querySelector<HTMLLabelElement>('.skill-input-label');
    const row = rootElement.querySelector<HTMLElement>('.skill-input-row');

    expect(label?.textContent?.trim()).toBe('Add a skill');
    expect(label?.nextElementSibling).toBe(row);
    expect(row?.querySelector('#skill-draft')).not.toBeNull();
    expect(row?.querySelector('button')?.textContent?.trim()).toBe('Add skill');
  });

  it('requires at least one skill before saving', () => {
    fixture.componentInstance.jobForm.patchValue({
      title: 'Angular Engineer',
      description: 'Build an accessible recruitment platform with Angular.',
      location: 'Pune',
      type: 'full-time',
      experienceLevel: 'mid',
      salaryMin: 700000,
      salaryMax: 900000,
      lastDateToApply: '2027-01-31',
    });
    fixture.componentInstance.saveJob();

    expect(fixture.componentInstance.skillError()).toBe('Add at least one required skill.');
  });
});
