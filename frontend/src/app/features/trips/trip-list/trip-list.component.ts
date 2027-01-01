import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TripService } from '../../../core/services/trip.service';
import { GroupService } from '../../../core/services/group.service';
import { DateInputComponent } from '../../../shared/components/date-input/date-input.component';
import { Trip } from '../../../core/models/trip.model';
import { Group } from '../../../core/models/group.model';

@Component({
  selector: 'app-trip-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, DateInputComponent],
  templateUrl: './trip-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./trip-list.component.css']
})
export class TripListComponent implements OnInit {
  private tripService = inject(TripService);
  private groupService = inject(GroupService);

  trips: Trip[] = [];
  groups: Group[] = [];
  isLoading = true;

  showCreateModal = false;
  tripName = '';
  destination = '';
  startDate = '';
  endDate = '';
  budget: number | null = null;
  groupId: number | null = null;
  isSaving = false;
  errorMessage = '';

  ngOnInit() {
    this.loadTrips();
    this.groupService.getGroups().subscribe(grps => this.groups = grps);
  }

  loadTrips() {
    this.isLoading = true;
    this.tripService.getTrips().subscribe({
      next: data => {
        this.trips = data;
        this.isLoading = false;
      },
      error: () => this.isLoading = false
    });
  }

  createTrip() {
    if (!this.tripName.trim()) {
      this.errorMessage = 'Please provide a trip name';
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';

    this.tripService.createTrip({
      name: this.tripName.trim(),
      destination: this.destination.trim() || undefined,
      start_date: this.startDate || undefined,
      end_date: this.endDate || undefined,
      budget: this.budget || 0,
      group_id: this.groupId || undefined
    }).subscribe({
      next: () => {
        this.isSaving = false;
        this.showCreateModal = false;
        this.tripName = '';
        this.destination = '';
        this.loadTrips();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to create trip';
      }
    });
  }

  deleteTrip(trip: Trip, event: Event) {
    event.stopPropagation();
    if (confirm(`Are you sure you want to delete the trip "${trip.name}"? This cannot be undone.`)) {
      this.tripService.deleteTrip(trip.id).subscribe({
        next: () => {
          this.trips = this.trips.filter(t => t.id !== trip.id);
        },
        error: err => {
          alert(err.error?.detail || 'Failed to delete trip');
        }
      });
    }
  }
}
