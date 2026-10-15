import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { GroupService } from '../../../core/services/group.service';
import { AuthService } from '../../../core/services/auth.service';
import { Group } from '../../../core/models/group.model';

@Component({
  selector: 'app-group-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './group-list.component.html',
  styleUrls: ['./group-list.component.css']
})
export class GroupListComponent implements OnInit {
  private groupService = inject(GroupService);
  authService = inject(AuthService);

  groups: Group[] = [];
  isLoading = true;

  // Modals
  showCreateModal = false;
  showJoinModal = false;

  newGroupName = '';
  newGroupDesc = '';
  inviteCodeToJoin = '';

  isSubmitting = false;
  errorMessage = '';

  ngOnInit() {
    this.loadGroups();
  }

  loadGroups() {
    this.isLoading = true;
    this.groupService.getGroups().subscribe({
      next: data => {
        this.groups = data;
        this.isLoading = false;
      },
      error: () => this.isLoading = false
    });
  }

  createGroup() {
    if (!this.newGroupName.trim()) {
      this.errorMessage = 'Please provide a group name';
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    this.groupService.createGroup({
      name: this.newGroupName.trim(),
      description: this.newGroupDesc.trim() || undefined
    }).subscribe({
      next: () => {
        this.isSubmitting = false;
        this.showCreateModal = false;
        this.newGroupName = '';
        this.newGroupDesc = '';
        this.loadGroups();
      },
      error: err => {
        this.isSubmitting = false;
        this.errorMessage = err.error?.detail || 'Failed to create group';
      }
    });
  }

  joinGroup() {
    if (!this.inviteCodeToJoin.trim()) {
      this.errorMessage = 'Please enter an invite code';
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    this.groupService.joinGroupByCode(this.inviteCodeToJoin.trim()).subscribe({
      next: () => {
        this.isSubmitting = false;
        this.showJoinModal = false;
        this.inviteCodeToJoin = '';
        this.loadGroups();
      },
      error: err => {
        this.isSubmitting = false;
        this.errorMessage = err.error?.detail || 'Invalid invitation code';
      }
    });
  }

  isGroupAdmin(g: Group): boolean {
    const currentUserId = this.authService.currentUser()?.id;
    if (!currentUserId) return false;
    if (g.created_by_id === currentUserId) return true;
    const member = g.members?.find(m => m.user_id === currentUserId);
    return member?.role === 'admin';
  }

  deleteGroup(g: Group, event: Event) {
    event.stopPropagation();
    if (confirm(`Are you sure you want to delete the group "${g.name}"? This action cannot be undone.`)) {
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
