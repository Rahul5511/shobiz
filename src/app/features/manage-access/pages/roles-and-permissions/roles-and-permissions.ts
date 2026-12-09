import { Component, ChangeDetectionStrategy, inject, OnInit } from '@angular/core';
import { WorkspaceService } from '../../../../shared/workspace/data-access/workspace.service';
import { RecordListComponent } from '../../../../shared/workspace/components/record-list/record-list';
import { RecordFormComponent } from '../../../../shared/workspace/components/record-form/record-form';
import { RecordDetailComponent } from '../../../../shared/workspace/components/record-detail/record-detail';
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-roles-and-permissions-page',
  standalone: true,
  imports: [RecordListComponent, RecordFormComponent, RecordDetailComponent],
  templateUrl: './roles-and-permissions.html',
  styleUrl: './roles-and-permissions.css',
})
export class RolesAndPermissionsPage implements OnInit {
  readonly s = inject(WorkspaceService);
  ngOnInit() {
    void this.s.loadApiRoles();
  }
}
