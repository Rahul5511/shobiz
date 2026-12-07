import { Pipe, PipeTransform } from '@angular/core';
import { formatPortalTimestamp } from '../utils/portal-date-time';

@Pipe({ name: 'portalDateTime', standalone: true })
export class PortalDateTimePipe implements PipeTransform {
  transform(value: string | Date | null | undefined): string {
    return formatPortalTimestamp(value);
  }
}
