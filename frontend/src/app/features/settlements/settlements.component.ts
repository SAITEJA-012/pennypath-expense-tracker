import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SettlementService } from '../../core/services/settlement.service';
import { GroupService } from '../../core/services/group.service';
import { AuthService } from '../../core/services/auth.service';
import { Settlement } from '../../core/models/settlement.model';
import { Group } from '../../core/models/group.model';

@Component({
  selector: 'app-settlements',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './settlements.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./settlements.component.css']
})
export class SettlementsComponent implements OnInit {
  private settlementService = inject(SettlementService);
  private groupService = inject(GroupService);
  authService = inject(AuthService);

  settlements: Settlement[] = [];
  groups: Group[] = [];
  isLoading = true;

  showModal = false;
  selectedGroupId: number | null = null;
  payeeId: number | null = null;
  amount: number | null = null;
  paymentMethod = 'UPI (Google Pay / PhonePe / Paytm)';
  proofNote = '';
  proofImage = '';
  proofFilename = '';
  isUploadingScreenshot = false;
  showProofModal = false;
  viewProofUrl = '';
  isSaving = false;
  errorMessage = '';

  availablePayees: { id: number; name: string }[] = [];

  ngOnInit() {
    this.loadHistory();
    this.groupService.getGroups().subscribe(grps => {
      this.groups = grps;
      this.populatePayees();
    });
  }

  loadHistory() {
    this.isLoading = true;
    this.settlementService.getHistory().subscribe({
      next: data => {
        this.settlements = data;
        this.isLoading = false;
      },
      error: () => this.isLoading = false
    });
  }

  onGroupChange() {
    this.populatePayees();
  }

  populatePayees() {
    const currentUserId = this.authService.currentUser()?.id;
    const payeeMap = new Map<number, string>();

    const targetGroups = this.selectedGroupId
      ? this.groups.filter(g => g.id === Number(this.selectedGroupId))
      : this.groups;

    for (const g of targetGroups) {
      for (const m of g.members) {
        if (m.user_id !== currentUserId) {
          payeeMap.set(m.user_id, m.user.full_name);
        }
      }
    }

    this.availablePayees = Array.from(payeeMap.entries()).map(([id, name]) => ({ id, name }));
    if (this.availablePayees.length > 0) {
      this.payeeId = this.availablePayees[0].id;
    }
  }

  openRecordModal() {
    this.populatePayees();
    this.amount = null;
    this.proofNote = '';
    this.proofImage = '';
    this.proofFilename = '';
    this.errorMessage = '';
    this.showModal = true;
  }

  onScreenshotSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.isUploadingScreenshot = true;
      this.settlementService.uploadProof(file).subscribe({
        next: res => {
          this.proofImage = res.proof_image_url;
          this.proofFilename = file.name;
          this.isUploadingScreenshot = false;
        },
        error: err => {
          this.isUploadingScreenshot = false;
          alert(err.error?.detail || 'Failed to upload screenshot');
        }
      });
    }
  }

  removeScreenshot() {
    this.proofImage = '';
    this.proofFilename = '';
  }

  viewProof(url: string) {
    this.viewProofUrl = url;
    this.showProofModal = true;
  }

  saveSettlement() {
    const currentUserId = this.authService.currentUser()?.id;
    if (!currentUserId || !this.payeeId || !this.amount || this.amount <= 0) {
      this.errorMessage = 'Please select a recipient and enter a valid amount';
      return;
    }

    this.isSaving = true;
    this.settlementService.recordSettlement({
      group_id: this.selectedGroupId ? Number(this.selectedGroupId) : undefined,
      payer_id: currentUserId,
      payee_id: this.payeeId,
      amount: this.amount,
      payment_method: this.paymentMethod,
      proof_note: this.proofNote.trim() || undefined,
      proof_image_url: this.proofImage || undefined,
      status: 'COMPLETED'
    }).subscribe({
      next: () => {
        this.isSaving = false;
        this.showModal = false;
        this.proofImage = '';
        this.proofFilename = '';
        this.loadHistory();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to record settlement';
      }
    });
  }
}
