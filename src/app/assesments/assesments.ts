import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, inject, Signal, effect, WritableSignal, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Subject, switchMap, takeUntil } from 'rxjs';
import { PatientDTO } from '../interfaces/patient';
import { PatientsService } from '../services/patients.service';
import { trigger, style, transition, animate, query, stagger } from '@angular/animations';
import { IonTitle, IonGrid, IonRow, IonCol, IonCard, IonCardHeader, IonCardContent, IonCardTitle, IonCardSubtitle, IonModal, IonHeader, IonToolbar, IonContent, IonButton, IonButtons, IonIcon, IonItem, IonImg, IonList, IonListHeader,IonLabel } from '@ionic/angular/standalone';
import { AssessmentService } from '../services/assessment.service';
import { Assessment } from '../interfaces/assesment';
import { Observation } from 'fhir/r4';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { MarkdownConverterService } from '../services/markdown.service';

@Component({
  selector: 'app-assesments',
  imports: [
    CommonModule,
    IonTitle, IonGrid, IonRow, IonCol, IonCard, IonCardHeader, 
    IonCardContent, IonCardTitle, IonCardSubtitle, IonModal, 
    IonHeader, IonToolbar, IonContent, IonButton, IonButtons, IonIcon,IonItem,IonImg,IonListHeader,IonList,IonLabel
  ],
  templateUrl: './assesments.html',
  styleUrl: './assesments.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [
    trigger('slideUp', [
      transition('void => *, * => *', [
        style({ transform: 'translateY(150px)', opacity: 0 }),
        animate('600ms cubic-bezier(0.35, 0, 0.25, 1)', style({ transform: 'translateY(0)', opacity: 1 }))
      ])
    ]),
    trigger('cardAnimation', [
      transition('* => *', [
        query(':enter', [
          style({ opacity: 0, transform: 'translateY(20px)' }),
          stagger(100, [
            animate('500ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
          ])
        ], { optional: true })
      ])
    ])
  ],
})
export class Assesments implements OnInit, OnDestroy {
  patientsService = inject(PatientsService);
  assessmentsService = inject(AssessmentService);

  patientIdSignal = toSignal(this.patientsService.selected_patient_changed_observable);
  selectedPatient: Signal<PatientDTO | undefined> = toSignal(
    toObservable(this.patientIdSignal).pipe(switchMap((id) => this.patientsService.getSelectedPatient(id)))
  );

  assessmentsLoading: WritableSignal<boolean> = signal(false);
  patientAssessments: WritableSignal<Assessment[]> = signal([]);
  isModalOpen = signal(false);
  destroy$: Subject<boolean> = new Subject<boolean>();
  selectedAssessment: WritableSignal<Assessment | undefined> = signal(undefined);
  modalMode: WritableSignal<'view' | 'add'> = signal('view');
  imageSelected:WritableSignal<boolean>=signal(false);
  imagePreview:WritableSignal<string  | null> = signal(null)
  selectedImages: File[] = [];
  readonly maxSlices = 10;
  activeHeatmap = signal(0);
  uploadError = signal('');
  feedbackSaving = signal(false);
  feedbackError = signal('');
  invalidImage: WritableSignal<boolean> = signal(false);
  markdownConverter = inject(MarkdownConverterService);
  loading: WritableSignal<boolean> = signal(false);



  constructor() {
    effect(() => {
      const patient = this.selectedPatient();
      this.patientAssessments.set([]);

      if (patient) {
        this.assessmentsLoading.set(true);
        setTimeout(() => {
          this.assessmentsService.getPatientAssessments(patient.id).pipe(takeUntil(this.destroy$)).subscribe((assessments: Assessment[]) => {
            this.patientAssessments.set(assessments);
            this.assessmentsLoading.set(false);
          });
        }, 50);
      }
    });
  }

  ngOnInit(): void {}

  ngOnDestroy(): void {
    this.destroy$.next(true);
    this.destroy$.unsubscribe();
  }

  setOpen(isOpen: boolean) {
    this.isModalOpen.set(isOpen);
  }
  showAssesment(assessment: Assessment){
    this.modalMode.set('view')
    this.activeHeatmap.set(0);
    this.feedbackError.set('');
    this.selectedAssessment.set(assessment);
    this.setOpen(true)
  }
  hideAssessment(){
    this.selectedAssessment.set(undefined);
    this.setOpen(false)
  }
  showAddAssessment(){
    console.log("open add assessment form")
    this.modalMode.set('add');
    this.setOpen(true);

  }
  closeAddAssessment(){
    console.log("close add assessment form")
  }
  openContext(){
    const element = document.createElement("input");
  }
  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    if (file.type !== 'image/png' && !file.name.toLowerCase().endsWith('.png')) {
      this.uploadError.set('Please select a PNG image.');
      return;
    }
    if (this.selectedImages.length >= this.maxSlices) {
      this.uploadError.set('You can add up to 10 slices.');
      return;
    }
    this.uploadError.set('');
    this.selectedImages.push(file);
    this.imageSelected.set(true);
    const reader = new FileReader();
    reader.onload = () => this.imagePreview.set(reader.result as string);
    reader.readAsDataURL(file);
  }
  resetImage(inputElement?: HTMLInputElement) {
    this.selectedImages = [];
    this.imageSelected.set(false);
    this.imagePreview.set(null);
    this.invalidImage.set(false);
    this.uploadError.set('');
    if (inputElement) inputElement.value = '';
  }
  changeHeatmap(direction: number) {
    const total = this.selectedAssessment()?.heatmapURLs?.length || 0;
    if (total) this.activeHeatmap.update(index => (index + direction + total) % total);
  }
  saveFeedback(decision: 'agree' | 'disagree') {
    const assessment = this.selectedAssessment();
    if (!assessment?.id || this.feedbackSaving()) return;
    this.feedbackSaving.set(true);
    this.feedbackError.set('');
    this.assessmentsService.saveFeedback(assessment.id, decision).subscribe({
      next: response => {
        const updated = this.assessmentsService.convertObservationToAssessment(response.result);
        this.patientAssessments.update(items => items.map(item => item.id === updated.id ? updated : item));
        if (this.selectedAssessment()?.id === updated.id) this.selectedAssessment.set(updated);
        this.feedbackSaving.set(false);
      },
      error: error => {
        this.feedbackError.set(error.error?.detail || 'Could not save feedback. Please try again.');
        this.feedbackSaving.set(false);
      }
    });
  }
  submitAssessment() {
    const patientId = this.selectedPatient()?.id;
    if (!patientId || !this.selectedImages.length || this.loading()) return;
    const formData = new FormData();
    this.selectedImages.forEach(file => formData.append('image_files', file));
    formData.append('patient_id', patientId);
    this.uploadError.set('');
    this.loading.set(true);
    this.assessmentsService.postPatientAssessment(formData).subscribe({
      next: response => {
        this.loading.set(false);
        if (response.status !== 'success' || !response.result) {
          this.uploadError.set(response.error || 'Assessment failed. Please try again.');
          return;
        }
        const assessment = this.assessmentsService.convertObservationToAssessment(response.result);
        this.selectedAssessment.set(assessment);
        this.activeHeatmap.set(0);
        this.patientAssessments.update(items => [...items, assessment]);
        this.modalMode.set('view');
      },
      error: error => {
        this.loading.set(false);
        this.uploadError.set(error.error?.detail || 'Assessment failed. Please try again.');
      }
    });
  }

  getSafeNotes(notes: string): SafeHtml {
    return this.markdownConverter.toHtml(notes);
  }
  getFirstNWords(text: string, wordCount: number = 20): string {
    if (!text) return '';
    const words = text.split(/\s+/);
    return words.length > wordCount
      ? words.slice(0, wordCount).join(' ') + '...'
      : text;
  }
}
