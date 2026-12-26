'use client';

import {useState} from 'react';
import {Pencil, Plus, Trash2, UsersRound} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Skeleton} from '@/components/ui/skeleton';
import {EmptyState} from '@/components/ui/empty-state';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {EmployeeFormDialog} from '@/components/settings/employee-form-dialog';
import {useDeleteEmployee, useEmployees} from '@/hooks/use-employees';
import {employeeHasPin} from '@/lib/utils/pin';
import type {Employee} from '@/types/employee';
import {useCanManage} from '@/hooks/use-staff-role';

export default function EmployeesPage() {
    const {data: employees, isLoading} = useEmployees();
    const deleteEmployee = useDeleteEmployee();
    const canManage = useCanManage();
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<Employee | null>(null);
    const [pendingDelete, setPendingDelete] = useState<Employee | null>(null);

    return (
        <AppShell title="Employees">
            <div className="mx-auto max-w-4xl p-4 md:p-6">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="max-w-prose text-sm text-muted-foreground">
                        Pick a cashier in the top bar before selling. Their name is saved with each sale and used in the
                        end of day report.
                        {!canManage && ' Only the store owner can change employees.'}
                    </p>
                    {canManage && (
                        <Button
                            className="shrink-0"
                            onClick={() => {
                                setEditing(null);
                                setFormOpen(true);
                            }}
                        >
                            <Plus className="h-4 w-4"/>
                            Add employee
                        </Button>
                    )}
                </div>

                {isLoading && (
                    <div className="flex flex-col gap-3">
                        {Array.from({length: 3}).map((_, i) => (
                            <Skeleton key={i} className="h-16 w-full"/>
                        ))}
                    </div>
                )}

                {!isLoading && employees?.length === 0 && (
                    <EmptyState
                        icon={UsersRound}
                        title="No employees yet"
                        description="Add your team so sales can be attributed to whoever's on the register."
                        action={canManage &&
                            <Button
                                onClick={() => {
                                    setEditing(null);
                                    setFormOpen(true);
                                }}
                            >
                                Add employee
                            </Button>
                        }
                    />
                )}

                <ul className={employees?.length ? 'divide-y rounded-lg border bg-card' : 'hidden'}>
                    {employees?.map((employee) => (
                        <li key={employee.id} className="py-2 pl-4 pr-2">
                            <div className="flex min-h-11 items-center justify-between gap-3">
                                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                                    <span className="break-words font-medium">{employee.name}</span>
                                    {!employee.active && <Badge variant="secondary">Inactive</Badge>}
                                    {employeeHasPin(employee) && (
                                        <span className="text-sm text-muted-foreground">PIN set</span>
                                    )}
                                </div>
                                {canManage && <div className="flex shrink-0 text-muted-foreground">
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Edit ${employee.name}`}
                                        onClick={() => {
                                            setEditing(employee);
                                            setFormOpen(true);
                                        }}
                                    >
                                        <Pencil className="h-4 w-4"/>
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Delete ${employee.name}`}
                                        onClick={() => setPendingDelete(employee)}
                                    >
                                        <Trash2 className="h-4 w-4"/>
                                    </Button>
                                </div>}
                            </div>
                        </li>
                    ))}
                </ul>
            </div>

            <EmployeeFormDialog key={formOpen ? editing?.id ?? 'new' : 'closed'} open={formOpen} onOpenChange={setFormOpen} employee={editing}/>
            <ConfirmDialog
                open={Boolean(pendingDelete)}
                onOpenChange={(open) => !open && setPendingDelete(null)}
                title="Delete employee?"
                description={`${pendingDelete?.name ?? 'This employee'} will be removed from the cashier picker. Past sales already tagged with their name keep that name.`}
                confirmLabel="Delete"
                onConfirm={() => pendingDelete && deleteEmployee.mutate(pendingDelete.id)}
            />
        </AppShell>
    );
}
