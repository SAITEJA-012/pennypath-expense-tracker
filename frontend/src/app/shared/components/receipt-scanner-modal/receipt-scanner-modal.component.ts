import { Component, EventEmitter, Output, inject, OnInit, OnDestroy, ViewChild, ElementRef, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AiService } from '../../../core/services/ai.service';
import { ExpenseService } from '../../../core/services/expense.service';
import { GroupService } from '../../../core/services/group.service';
import { TripService } from '../../../core/services/trip.service';
import { AuthService } from '../../../core/services/auth.service';
import { DateInputComponent } from '../date-input/date-input.component';
import { ReceiptScanResult, ReceiptItem } from '../../../core/models/ai.model';
import { ExpenseCategory } from '../../../core/models/expense.model';
import { Group } from '../../../core/models/group.model';
import { Trip } from '../../../core/models/trip.model';

@Component({
  selector: 'app-receipt-scanner-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, DateInputComponent],
  templateUrl: './receipt-scanner-modal.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./receipt-scanner-modal.component.css']
})
export class ReceiptScannerModalComponent implements OnInit, OnDestroy {
  @Output() close = new EventEmitter<void>();
  @Output() expenseCreated = new EventEmitter<void>();

  @ViewChild('cameraInput') cameraInputRef!: ElementRef<HTMLInputElement>;
  @ViewChild('fileInput') fileInputRef!: ElementRef<HTMLInputElement>;
  @ViewChild('videoPlayer') videoPlayerRef?: ElementRef<HTMLVideoElement>;

  private aiService = inject(AiService);
  private expenseService = inject(ExpenseService);
  private groupService = inject(GroupService);
  private tripService = inject(TripService);
  public authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);

  // States: 'upload' | 'camera' | 'scanning' | 'review' | 'saving'
  state: 'upload' | 'camera' | 'scanning' | 'review' | 'saving' = 'upload';
  statusMessage = 'Preparing neural OCR engine...';
  scanProgress = 0;
  errorMessage = '';

  // Camera stream variables
  mediaStream: MediaStream | null = null;
  hasMultipleCameras = false;
  currentFacingMode: 'environment' | 'user' = 'environment';

  selectedFile: File | null = null;
  imagePreviewUrl: string | null = null;
  scanResult: ReceiptScanResult | null = null;

  // Form Fields
  categories: ExpenseCategory[] = [];
  groups: Group[] = [];
  trips: Trip[] = [];

  formTitle = '';
  formAmount: number | null = null;
  formDate = '';
  formMerchant = '';
  formCategoryId: number | null = null;
  formTaxAmount: number | null = null;
  formNotes = '';
  formDestination: 'PERSONAL' | 'GROUP' | 'TRIP' = 'PERSONAL';
  formGroupId: number | null = null;
  formTripId: number | null = null;
  formItems: ReceiptItem[] = [];

  ngOnInit() {
    this.formDate = new Date().toISOString().substring(0, 10);
    this.loadMetadata();
  }

  ngOnDestroy() {
    this.stopLiveCamera();
  }

  loadMetadata() {
    this.expenseService.getCategories().subscribe({
      next: cats => {
        this.categories = cats;
      }
    });

    this.groupService.getGroups().subscribe({
      next: grps => {
        this.groups = grps;
      }
    });

    this.tripService.getTrips().subscribe({
      next: trps => {
        this.trips = trps;
      }
    });
  }

  triggerCamera() {
    this.startLiveCamera('environment');
  }

  async startLiveCamera(facing: 'environment' | 'user' = 'environment') {
    this.errorMessage = '';
    this.currentFacingMode = facing;

    // Check if mediaDevices API is available
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      console.warn('getUserMedia not supported in this browser, opening file picker');
      this.errorMessage = 'Live camera stream is not supported in this browser environment. Opening photo picker...';
      this.triggerMobileCameraFallback();
      return;
    }

    try {
      this.stopLiveCamera();

      // Check for multiple video input devices (front/back camera)
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter(d => d.kind === 'videoinput');
        this.hasMultipleCameras = videoInputs.length > 1;
      } catch {
        this.hasMultipleCameras = false;
      }

      let constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      };

      try {
        this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch {
        // Fallback to basic constraint if high-res / facingMode fails
        this.mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      this.state = 'camera';
      this.cdr.detectChanges();

      if (this.videoPlayerRef?.nativeElement && this.mediaStream) {
        this.videoPlayerRef.nativeElement.srcObject = this.mediaStream;
        await this.videoPlayerRef.nativeElement.play();
      }
    } catch (err: any) {
      console.warn('Camera access failed:', err);
      this.stopLiveCamera();
      this.state = 'upload';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        this.errorMessage = 'Camera permission was denied. Please allow camera permissions in your browser or select an image file.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        this.errorMessage = 'No camera device detected on your system. Please select a photo from your files.';
      } else {
        this.errorMessage = 'Could not access live camera. Opening file picker...';
        this.triggerMobileCameraFallback();
      }
      this.cdr.detectChanges();
    }
  }

  toggleCameraFacing() {
    const nextFacing = this.currentFacingMode === 'environment' ? 'user' : 'environment';
    this.startLiveCamera(nextFacing);
  }

  stopLiveCamera() {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => {
        try {
          track.stop();
        } catch (e) {
          console.warn('Error stopping track:', e);
        }
      });
      this.mediaStream = null;
    }
    if (this.videoPlayerRef?.nativeElement) {
      this.videoPlayerRef.nativeElement.srcObject = null;
    }
  }

  captureFrame() {
    if (!this.videoPlayerRef?.nativeElement) return;
    const video = this.videoPlayerRef.nativeElement;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);

    this.stopLiveCamera();

    canvas.toBlob((blob) => {
      if (blob) {
        const file = new File([blob], `receipt_${Date.now()}.jpg`, { type: 'image/jpeg' });
        this.processFile(file);
      } else {
        this.state = 'upload';
        this.errorMessage = 'Could not capture photo from video feed.';
        this.cdr.detectChanges();
      }
    }, 'image/jpeg', 0.95);
  }

  cancelCamera() {
    this.stopLiveCamera();
    this.state = 'upload';
    this.cdr.detectChanges();
  }

  triggerMobileCameraFallback() {
    if (this.cameraInputRef) {
      this.cameraInputRef.nativeElement.click();
    }
  }

  triggerFilePicker() {
    this.stopLiveCamera();
    if (this.fileInputRef) {
      this.fileInputRef.nativeElement.click();
    }
  }

  onFileChange(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.processFile(input.files[0]);
    }
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer && event.dataTransfer.files.length > 0) {
      this.processFile(event.dataTransfer.files[0]);
    }
  }

  loadSampleReceipt() {
    // Generate sample receipt canvas for instant demonstration
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 400, 560);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BLUE TOKAI COFFEE', 200, 50);
      ctx.font = '12px sans-serif';
      ctx.fillText('Indiranagar, Bangalore • Tax Invoice', 200, 75);
      ctx.fillText(`Date: ${new Date().toLocaleDateString('en-GB')}`, 200, 95);

      ctx.strokeStyle = '#cbd5e1';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(30, 115);
      ctx.lineTo(370, 115);
      ctx.stroke();

      ctx.font = '14px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('1x Cold Brew Nitro', 40, 150);
      ctx.textAlign = 'right';
      ctx.fillText('₹ 260.00', 360, 150);

      ctx.textAlign = 'left';
      ctx.fillText('1x Almond Croissant', 40, 185);
      ctx.textAlign = 'right';
      ctx.fillText('₹ 190.00', 360, 185);

      ctx.beginPath();
      ctx.moveTo(30, 220);
      ctx.lineTo(370, 220);
      ctx.stroke();

      ctx.fillText('CGST (2.5%)', 40, 250);
      ctx.fillText('₹ 11.25', 360, 250);
      ctx.fillText('SGST (2.5%)', 40, 280);
      ctx.fillText('₹ 11.25', 360, 280);

      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('GRAND TOTAL', 40, 330);
      ctx.fillText('₹ 472.50', 360, 330);

      ctx.font = 'italic 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Thank you for drinking fresh coffee!', 200, 390);

      canvas.toBlob(blob => {
        if (blob) {
          const sampleFile = new File([blob], 'sample_coffee_receipt.png', { type: 'image/png' });
          this.processFile(sampleFile);
        }
      });
    }
  }

  processFile(file: File) {
    this.selectedFile = file;
    this.errorMessage = '';
    this.state = 'scanning';
    this.statusMessage = 'Uploading receipt image...';
    this.scanProgress = 20;

    // Create preview
    const reader = new FileReader();
    reader.onload = () => {
      this.imagePreviewUrl = reader.result as string;
    };
    reader.readAsDataURL(file);

    // Call Hybrid Backend Scanner
    this.aiService.scanReceiptImage(file).subscribe({
      next: (res: ReceiptScanResult) => {
        if (res.engine_used === 'CLIENT_OCR_REQUIRED') {
          // Fall back to client Tesseract.js OCR
          this.statusMessage = 'Running local on-device OCR...';
          this.scanProgress = 45;
          this.runClientTesseract(file);
        } else {
          // Gemini Vision returned high-accuracy result!
          this.scanProgress = 100;
          this.populateReviewData(res);
        }
      },
      error: () => {
        // If backend endpoint failed, fallback to client Tesseract OCR directly
        this.statusMessage = 'Running local on-device OCR...';
        this.scanProgress = 50;
        this.runClientTesseract(file);
      }
    });
  }

  async runClientTesseract(file: File) {
    try {
      this.statusMessage = 'Optimizing image for neural OCR...';
      const processedImage = await this.preprocessImage(file);

      this.statusMessage = 'Initializing Tesseract neural model...';
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      this.statusMessage = 'Scanning & extracting text lines...';
      this.scanProgress = 75;

      const ret = await worker.recognize(processedImage);
      await worker.terminate();

      const extractedText = ret.data.text;
      this.statusMessage = 'Parsing amounts, vendor & dates...';
      this.scanProgress = 90;

      // Send OCR text to backend heuristic parser
      this.aiService.parseReceiptText(extractedText).subscribe({
        next: (parsed: ReceiptScanResult) => {
          this.scanProgress = 100;
          this.populateReviewData(parsed);
        },
        error: () => {
          this.fallbackManualReview();
        }
      });
    } catch (err) {
      console.warn('Client OCR encountered error, falling back to manual entry with preview', err);
      this.fallbackManualReview();
    }
  }

  private preprocessImage(file: File): Promise<string | File> {
    return new Promise((resolve) => {
      const img = new Image();
      const reader = new FileReader();
      reader.onload = (e) => {
        img.src = e.target?.result as string;
      };
      img.onload = () => {
        const maxDim = 1600;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      };
      img.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  }

  populateReviewData(result: ReceiptScanResult) {
    this.scanResult = result;
    this.formTitle = result.title || (result.merchant ? `${result.merchant} Expense` : 'Scanned Expense');
    this.formAmount = result.amount !== undefined && result.amount !== null ? Number(result.amount) : null;
    this.formDate = result.date ? String(result.date) : new Date().toISOString().substring(0, 10);
    this.formMerchant = result.merchant || '';
    this.formCategoryId = result.category_id || (this.categories.length > 0 ? this.categories[0].id : null);
    this.formTaxAmount = result.tax_amount !== undefined && result.tax_amount !== null ? Number(result.tax_amount) : null;
    this.formItems = result.items || [];

    if (result.tax_amount) {
      this.formNotes = `Tax/GST: ₹${result.tax_amount}`;
    }

    this.state = 'review';
  }

  fallbackManualReview() {
    this.formTitle = 'Scanned Receipt';
    this.formDate = new Date().toISOString().substring(0, 10);
    this.formCategoryId = this.categories.length > 0 ? this.categories[0].id : null;
    this.state = 'review';
  }

  saveExpense() {
    if (!this.formTitle.trim()) {
      this.errorMessage = 'Please provide an expense title';
      return;
    }
    if (!this.formAmount || this.formAmount <= 0) {
      this.errorMessage = 'Please enter a valid amount greater than 0';
      return;
    }

    this.state = 'saving';
    this.errorMessage = '';

    const payload: any = {
      title: this.formTitle.trim(),
      amount: this.formAmount,
      currency: 'INR',
      date: new Date(this.formDate).toISOString(),
      category_id: this.formCategoryId,
      merchant: this.formMerchant.trim() || undefined,
      notes: this.formNotes.trim() || (this.scanResult?.raw_text ? `OCR Scanned: ${this.formMerchant}` : undefined),
      split_type: 'EQUAL'
    };

    if (this.formDestination === 'GROUP' && this.formGroupId) {
      payload.group_id = this.formGroupId;
    } else if (this.formDestination === 'TRIP' && this.formTripId) {
      payload.trip_id = this.formTripId;
    }

    this.expenseService.createExpense(payload).subscribe({
      next: () => {
        this.expenseCreated.emit();
        this.closeModal();
      },
      error: err => {
        this.state = 'review';
        this.errorMessage = err.error?.detail || 'Failed to record scanned expense';
      }
    });
  }

  retake() {
    this.stopLiveCamera();
    this.selectedFile = null;
    this.imagePreviewUrl = null;
    this.scanResult = null;
    this.state = 'upload';
    this.errorMessage = '';
  }

  closeModal() {
    this.stopLiveCamera();
    this.close.emit();
  }
}
