import { Component, ViewChild, AfterViewInit, OnDestroy } from '@angular/core';
import { NotificationBannerComponent } from '../notification-banner/notification-banner.component';
import { NotificationService, NotificationConfig } from '../../service/notification.service';

@Component({
  selector: 'ga-notification-wrapper',
  standalone: true,
  imports: [NotificationBannerComponent],
  template: `
    <ga-notification-banner #banner></ga-notification-banner>
  `,
})
export class NotificationWrapperComponent implements AfterViewInit, OnDestroy {
  notification$ = this.notificationService.getNotification();

  @ViewChild('banner') banner!: NotificationBannerComponent;

  private unsub: any;

  constructor(private notificationService: NotificationService) {}

  ngAfterViewInit(): void {
    this.unsub = this.notification$.subscribe((config: NotificationConfig | null) => {
      if (config && config.message && this.banner) {
        if (config.type === 'success') {
          this.banner.show(config.message, config.duration);
        } else {
          this.banner.showError(config.message, config.duration);
        }
      }
    });
  }

  ngOnDestroy(): void {
    if (this.unsub) {
      this.unsub.unsubscribe();
    }
  }
}
