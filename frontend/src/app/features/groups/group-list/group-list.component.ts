import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { GroupService } from '../../../core/services/group.service';
import { AuthService } from '../../../core/services/auth.service';
import { Group, GroupType } from '../../../core/models/group.model';

@Component({
  selector: 'app-group-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './group-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./group-list.component.css']
})
export class GroupListComponent implements OnInit {
  private groupService = inject(GroupService);
  private router = inject(Router);
  authService = inject(AuthService);

  groups: Group[] = [];
  filteredGroups: Group[] = [];
  roomCount = 0;
  tripCount = 0;
  isLoading = true;

  // Hub Filter
  modeFilter: 'ALL' | 'ROOM' | 'TRIP' = 'ALL';

  // Modals
  showCreateModal = false;
  showJoinModal = false;

  // Create Form
  newGroupType: GroupType = 'ROOM';
  newGroupName = '';
  newGroupDesc = '';
  selectedSlotPreset: number | 'CUSTOM' = 3;
  customMemberSlots = 4;

  // Join Form
  inviteCodeToJoin = '';
  joinModeHint: GroupType = 'ROOM';

  copiedGroupId: number | null = null;
  isSubmitting = false;
  errorMessage = '';

  ngOnInit() {
    this.loadGroups();
  }

  loadGroups() {
    this.isLoading = true;
    this.groupService.getGroups().subscribe({
      next: data => {
        this.groups = data || [];
        this.recomputeHubView();
        this.isLoading = false;
      },
      error: () => this.isLoading = false
    });
  }

  recomputeHubView() {
    this.roomCount = this.groups.filter(g => (g.group_type || 'ROOM').toUpperCase() === 'ROOM').length;
    this.tripCount = this.groups.filter(g => (g.group_type || 'ROOM').toUpperCase() === 'TRIP').length;
    this.filteredGroups = this.modeFilter === 'ALL'
      ? this.groups
      : this.groups.filter(g => (g.group_type || 'ROOM').toUpperCase() === this.modeFilter);
  }

  openCreateModal(type: GroupType = 'ROOM') {
    this.newGroupType = type;
    this.newGroupName = '';
    this.newGroupDesc = '';
    this.selectedSlotPreset = 3;
    this.customMemberSlots = 4;
    this.errorMessage = '';
    this.showCreateModal = true;
  }

  openJoinModal(type: GroupType = 'ROOM') {
    this.joinModeHint = type;
    this.inviteCodeToJoin = '';
    this.errorMessage = '';
    this.showJoinModal = true;
  }

  setModeFilter(mode: 'ALL' | 'ROOM' | 'TRIP') {
    this.modeFilter = mode;
    this.recomputeHubView();
  }

  get effectiveTargetMembers(): number {
    if (this.selectedSlotPreset === 'CUSTOM') {
      return Math.max(2, Math.min(50, Number(this.customMemberSlots) || 4));
    }
    return this.selectedSlotPreset;
  }

  createGroup() {
    if (!this.newGroupName.trim()) {
      this.errorMessage = this.newGroupType === 'TRIP'
        ? 'Please enter a Trip Name'
        : 'Please enter a Room / Flat Name';
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    this.groupService.createGroup({
      name: this.newGroupName.trim(),
      description: this.newGroupDesc.trim() || undefined,
      group_type: this.newGroupType,
      target_members: this.effectiveTargetMembers
    }).subscribe({
      next: created => {
        this.isSubmitting = false;
        this.showCreateModal = false;
        this.newGroupName = '';
        this.newGroupDesc = '';
        this.router.navigate(['/groups', created.id]);
      },
      error: err => {
        this.isSubmitting = false;
        this.errorMessage = err.error?.detail || 'Failed to create sharing group';
      }
    });
  }

  joinGroup() {
    if (!this.inviteCodeToJoin.trim()) {
      this.errorMessage = 'Please enter a passkey or invite code';
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    this.groupService.joinGroupByCode(this.inviteCodeToJoin.trim()).subscribe({
      next: joined => {
        this.isSubmitting = false;
        this.showJoinModal = false;
        this.inviteCodeToJoin = '';
        this.router.navigate(['/groups', joined.id]);
      },
      error: err => {
        this.isSubmitting = false;
        this.errorMessage = err.error?.detail || 'Invalid passkey or invitation code';
      }
    });
  }

  copyPasskey(code: string, groupId: number, event: Event) {
    event.stopPropagation();
    event.preventDefault();
    navigator.clipboard.writeText(code);
    this.copiedGroupId = groupId;
    setTimeout(() => {
      if (this.copiedGroupId === groupId) {
        this.copiedGroupId = null;
      }
    }, 2000);
  }

  isGroupAdmin(g: Group): boolean {
    const currentUserId = this.authService.currentUser()?.id;
    if (!currentUserId) return false;
    if (g.created_by_id === currentUserId) return true;
    const member = g.members?.find(m => m.user_id === currentUserId);
    return member?.role === 'admin';
  }

  getGroupTypeLabel(g: Group): string {
    return (g.group_type || 'ROOM').toUpperCase() === 'TRIP' ? 'Trip Sharing' : 'Room Sharing';
  }

  getGroupTypeIcon(g: Group): string {
    return (g.group_type || 'ROOM').toUpperCase() === 'TRIP' ? 'flight_takeoff' : 'home';
  }

  getTargetSlotLabel(g: Group): string {
    const joined = g.members?.length || 0;
    const target = Math.max(joined, g.target_members || joined);
    return `${joined} of ${target} Members Joined`;
  }

  deleteGroup(g: Group, event: Event) {
    event.stopPropagation();
    event.preventDefault();
    const label = (g.group_type || 'ROOM').toUpperCase() === 'TRIP' ? 'Trip' : 'Room';
    if (confirm(`Are you sure you want to dissolve ${label} "${g.name}"? This action cannot be undone and deletes all shared bills.`)) {
      this.groupService.deleteGroup(g.id).subscribe({
        next: () => {
          this.loadGroups();
        },
        error: err => {
          alert(err.error?.detail || 'Failed to delete group');
        }
      });
    }
  }
}
