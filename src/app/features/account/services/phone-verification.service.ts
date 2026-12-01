import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL_TOKEN } from '../../../core/config/api.config';
import { apiRequestOptions } from '../../../core/utils/api-request-options';
import {
  ChallengeResponse,
  PhoneVerificationRequest,
  VerifyChallengeRequest,
} from '../models/account-api.models';

/** Both endpoints require a recently authenticated user token. */
@Injectable({ providedIn: 'root' })
export class PhoneVerificationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL_TOKEN).replace(/\/+$/, '');

  /** An accepted challenge does not imply SMS delivery or availability of the number. */
  start(request: PhoneVerificationRequest, accessToken: string): Observable<ChallengeResponse> {
    return this.http.post<ChallengeResponse>(
      `${this.baseUrl}/api/v1/phone/verification`,
      request,
      apiRequestOptions(accessToken),
    );
  }

  verify(
    challengeId: string,
    request: VerifyChallengeRequest,
    accessToken: string,
  ): Observable<void> {
    return this.http.post<void>(
      `${this.baseUrl}/api/v1/phone/verification/${encodeURIComponent(challengeId)}/verify`,
      request,
      apiRequestOptions(accessToken),
    );
  }
}
