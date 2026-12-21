import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { INewsItem, INewsListResponse } from '../../app/models/news.model';
import { CommunicationService, DashboardStats } from '../../service/communication/communication.service';
import { StatTileComponent } from '../stat-tile/stat-tile.component';

@Component({
  selector: 'ga-admin-home',
  standalone: true,
  imports: [DatePipe, RouterLink, StatTileComponent],
  templateUrl: './admin-home.component.html',
  styleUrl: './admin-home.component.scss'
})
export class AdminHomeComponent implements OnInit {
  private readonly service = inject(CommunicationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly actions = [
    // Opening a fresh builder without loadDraft would discard an existing draft.
    { label: 'Exam builder', description: 'Create an exam or resume a draft', icon: 'ph-exam',
      path: '/create-exam', query: { loadDraft: 'true' } },
    { label: 'Upload PDF', description: 'Add study material', icon: 'ph-upload-simple', path: '/upload-file' },
    { label: 'Manage banners', description: 'Update the app carousel', icon: 'ph-images', path: '/ads' },
    { label: 'Maintenance mode', description: 'Check or change app access', icon: 'ph-wrench', path: '/maintenance' }
  ];

  stats?: DashboardStats;
  news?: INewsItem[];
  loadingStats = false;
  loadingNews = false;

  ngOnInit(): void {
    this.fetchDashboardStats();
    this.loadNews();
  }

  fetchDashboardStats(): void {
    this.loadingStats = true;
    this.service.getDashboardStats().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: stats => {
        this.stats = stats;
        this.loadingStats = false;
      },
      error: () => this.loadingStats = false
    });
  }

  loadNews(): void {
    this.loadingNews = true;
    this.service.getAllPublicNews(4).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response: INewsListResponse) => {
        this.news = response?.items ?? [];
        this.loadingNews = false;
      },
      error: () => this.loadingNews = false
    });
  }
}
