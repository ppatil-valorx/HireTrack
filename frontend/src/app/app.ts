import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterOutlet } from '@angular/router';
import { Header } from './layout/header/header';
import { LoadingBar } from './core/loading/loading-bar/loading-bar';
import { Toast } from './core/notifications/toast/toast';

@Component({
  imports: [Header, LoadingBar, RouterOutlet, Toast],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly pageTitle = inject(Title);

  constructor() {
    this.pageTitle.setTitle('HireTrack');
  }
}
