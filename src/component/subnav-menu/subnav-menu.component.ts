import { Component, ElementRef, ViewChild } from '@angular/core';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'ga-subnav-menu',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './subnav-menu.component.html',
  styleUrls: ['./subnav-menu.component.scss']
})
export class SubnavMenuComponent {
  @ViewChild('toggle') private toggle!: ElementRef<HTMLButtonElement>;

  readonly groups = [
    {
      name: 'Workspace',
      links: [
        { path: '/', label: 'Home', icon: 'ph-house' },
        { path: '/users', label: 'User Management', icon: 'ph-users' },
        { path: '/exam', label: 'Exam Management', icon: 'ph-graduation-cap' }
      ]
    },
    {
      name: 'Content',
      links: [
        { path: '/file', label: 'File Management', icon: 'ph-folder-open' },
        { path: '/news', label: 'News Management', icon: 'ph-newspaper' },
        { path: '/ads', label: 'Ads Management', icon: 'ph-megaphone' }
      ]
    }
  ];

  readonly matchPage: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored'
  };

  collapsed = true;

  toggleCollapse(): void {
    this.collapsed = !this.collapsed;
  }

  dismiss(): void {
    if (!this.collapsed) {
      this.collapsed = true;
      this.toggle.nativeElement.focus();
    }
  }

  onFocusOut(event: FocusEvent): void {
    const panel = event.currentTarget as HTMLElement;
    if (event.relatedTarget instanceof Node && !panel.contains(event.relatedTarget)) {
      this.collapsed = true;
    }
  }
}
