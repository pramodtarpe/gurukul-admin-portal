import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpBackend } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { PriceTier } from '../../app/models/price-tier';

export interface DashboardStats {
  totalUsers: number;
  totalExams: number;
  totalPdfs: number;
}

export type SalesTier = Exclude<PriceTier, 'FREE'> | 'UNCLASSIFIED';

export interface SalesTierSummary {
  tier: SalesTier;
  sales: number;
  revenueInPaise: number | null;
}

export interface SalesTotals {
  totalSales: number;
  totalRevenueInPaise: number | null;
  unpricedSales: number;
}

export interface ItemSales extends SalesTotals {
  buyerEmails: string[];
}

export interface SalesSummary extends SalesTotals {
  tiers: SalesTierSummary[];
}

export interface SalesBreakdown {
  all: SalesSummary;
  exams: SalesSummary;
  pdfs: SalesSummary;
}

export interface SalesReport {
  currency: 'INR';
  currentMonth: string;
  allTime: SalesBreakdown;
  months: Record<string, SalesBreakdown>;
  rollingDays?: Record<string, SalesBreakdown>;
}

@Injectable({
  providedIn: 'root'
})
export class CommunicationService {
  private http = inject(HttpClient);
  // Inject HttpBackend to create requests that bypass interceptors
  private httpBackend = inject(HttpBackend);

  // --- EXAM MANAGEMENT APIs ---
  getAllExams(type: string, cursor?: string): Observable<any> {
    let apiUrl = `${environment.apiBase}/api/admin/exam/all?type=${type}`;
    if (cursor) {
      apiUrl += `&cursor=${encodeURIComponent(cursor)}`;
    }
    return this.http.get<any>(apiUrl);
  }

  getExamById(examId: string): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/exam/${examId}`;
    return this.http.get<any>(apiUrl);
  }

  createExam(examData: any): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/exam/create`;
    return this.http.post<any>(apiUrl, examData);
  }

  updateExam(examId: string, examData: any): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/exam/update`;
    return this.http.put<any>(apiUrl, examData);
  }

  getExamAttempts(examId: string, cursor?: string): Observable<any> {
    let apiUrl = `${environment.apiBase}/api/admin/exam/attempts/${examId}?limit=15`;
    if (cursor) {
      apiUrl += `&cursor=${encodeURIComponent(cursor)}`;
    }
    return this.http.get<any>(apiUrl);
  }

  getExamAttemptByEmail(examId: string, email: string): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/exam/attempt/${examId}?email=${encodeURIComponent(email)}`;
    return this.http.get<any>(apiUrl);
  }

  getUserProfileByEmail(email: string): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/profile?email=${encodeURIComponent(email)}`;
    return this.http.get<any>(apiUrl);
  }

  deleteExam(examId: string): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/exam/${examId}`;
    return this.http.delete<any>(apiUrl);
  }

  // --- USER MANAGEMENT APIs ---
  getAllUsers(cursor?: string): Observable<any> {
    let apiUrl = `${environment.apiBase}/api/admin/profiles`;
    if (cursor) {
      apiUrl += `?cursor=${encodeURIComponent(cursor)}`;
    }
    return this.http.get<any>(apiUrl);
  }

  // --- ADMIN PROFILE APIs ---
  getAdminProfile(): Observable<any> {
    return this.http.get<any>(`${environment.apiBase}/api/user/profile`);
  }

  updateAdminProfile(payload: { name: string; phoneNumber: string }): Observable<any> {
    return this.http.patch<any>(`${environment.apiBase}/api/user/profile`, payload);
  }

  // --- PDF MANAGEMENT APIs ---
  getAllPdfs(examType: string, cursor?: string): Observable<any> {
    let apiUrl = `${environment.apiBase}/api/admin/pdf/${examType}`;
    if (cursor) {
      apiUrl += `?cursor=${encodeURIComponent(cursor)}`;
    }
    return this.http.get<any>(apiUrl);
  }

  deletePdf(pdfId: string): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/pdf/${pdfId}`;
    return this.http.delete<any>(apiUrl);
  }

  // S3 UPLOAD STEP 1: Get Presigned URL
  generatePdfPresignedUrl(payload: { fileName: string, examType: string, contentType: string }): Observable<any> {
    return this.http.post<any>(`${environment.apiBase}/api/admin/pdf/generate-url`, payload);
  }

  // --- DIAGRAM MANAGEMENT APIs ---

  // S3 UPLOAD STEP 1: Get Diagram Presigned URL
  generateDiagramPresignedUrl(fileName: string, examType: string, fileType: string): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/exam/diagram/generate-url?fileName=${fileName}&examType=${examType}`;
    return this.http.post<any>(apiUrl, {}, {
      headers: {
        'X-File-Type': fileType
      }
    });
  }

  // S3 UPLOAD STEP 2: Upload directly to S3 (Bypasses Auth Interceptor)
  uploadFileToS3(uploadUrl: string, file: File): Observable<any> {
    const bypassHttp = new HttpClient(this.httpBackend);
    return bypassHttp.put(uploadUrl, file, {
      headers: {
        'Content-Type': file.type
      }
    });
  }

  // S3 UPLOAD STEP 3: Confirm the Upload
  confirmPdfUpload(payload: { title: string, examType: string, fileKey: string, priceTier: PriceTier }): Observable<any> {
    return this.http.post<any>(`${environment.apiBase}/api/admin/pdf/confirm`, payload);
  }

  // --- MAINTENANCE MODE APIs ---
  toggleMaintenance(enable: boolean): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/system/maintenance?enable=${enable}`;
    return this.http.post<any>(apiUrl, {});
  }

  getMaintenanceStatus(): Observable<{ maintenanceMode: boolean }> {
    return this.http.get<any>(`${environment.apiBase}/api/public/config/status`);
  }

  // --- DASHBOARD STATS API ---
  getDashboardStats(): Observable<DashboardStats> {
    return this.http.get<DashboardStats>(`${environment.apiBase}/api/admin/dashboard/stats`);
  }

  getItemSales(type: 'EXAM' | 'PDF', id: string): Observable<ItemSales> {
    return this.http.get<ItemSales>(`${environment.apiBase}/api/admin/dashboard/sales/${type}/${encodeURIComponent(id)}`);
  }

  getSalesReport(): Observable<SalesReport> {
    return this.http.get<SalesReport>(`${environment.apiBase}/api/admin/dashboard/sales`, {
      params: { breakdown: true }
    });
  }

  // --- NEWS MANAGEMENT APIs ---

  // Generate presigned URL for news image upload to S3
  generateNewsImagePresignedUrl(fileName: string, fileType: string): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/news/image-url?fileName=${encodeURIComponent(fileName)}`;
    return this.http.post<any>(apiUrl, {}, {
      headers: {
        'X-File-Type': fileType // <-- ADDED THIS HEADER
      }
    });
  }

  // Upload file directly to S3 (bypasses Auth Interceptor)
  uploadNewsImageToS3(uploadUrl: string, file: File): Observable<any> {
    const bypassHttp = new HttpClient(this.httpBackend);
    return bypassHttp.put(uploadUrl, file, {
      headers: {
        'Content-Type': file.type // S3 Content-Type will now match X-File-Type perfectly
      },
      responseType: 'text' // <-- PREVENTS ANGULAR JSON PARSE ERROR ON S3 SUCCESS
    });
  }

  // Create a new news item
  createNews(payload: any): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/news`;
    return this.http.post<any>(apiUrl, payload);
  }

  // Fetch all public news with pagination (cursor-based)
  getAllPublicNews(limit: number, cursor?: string): Observable<any> {
    let apiUrl = `${environment.apiBase}/api/public/news?limit=${limit}`;
    if (cursor) {
      apiUrl += `&cursor=${encodeURIComponent(cursor)}`;
    }
    return this.http.get<any>(apiUrl);
  }

  // Delete a news item
  deleteNews(newsId: string): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/news/${newsId}`;
    return this.http.delete<any>(apiUrl);
  }

  // --- CAROUSEL / ADS MANAGEMENT APIs ---

  // S3 UPLOAD STEP 1: Get presigned URL for carousel image upload to S3
  generateCarouselImagePresignedUrl(fileName: string, fileType: string): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/carousel/image-url?fileName=${encodeURIComponent(fileName)}`;
    return this.http.post<any>(apiUrl, {}, {
      headers: {
        'X-File-Type': fileType
      }
    });
  }

  // Upload file directly to S3 (bypasses Auth Interceptor)
  uploadCarouselImageToS3(uploadUrl: string, file: File): Observable<any> {
    const bypassHttp = new HttpClient(this.httpBackend);
    return bypassHttp.put(uploadUrl, file, {
      headers: {
        'Content-Type': file.type
      },
      responseType: 'text'
    });
  }

  // Replace a carousel image at specific index (0-4)
  replaceCarouselImage(index: number, newImageUrl: string): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/carousel/replace/${index}`;
    return this.http.post<any>(apiUrl, { newImageUrl });
  }

  // Remove a carousel image at specific index (0-4)
  removeCarouselImage(index: number): Observable<any> {
    const apiUrl = `${environment.apiBase}/api/admin/carousel/remove/${index}`;
    return this.http.post<any>(apiUrl, {});
  }

  // Fetch public carousel banners (no auth required)
  getCarouselBanners(): Observable<string[]> {
    return this.http.get<string[]>(`${environment.apiBase}/api/public/carousel/banners`);
  }
}
