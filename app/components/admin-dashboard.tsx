'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';
import {
  Activity,
  ArrowLeft,
  Bell,
  BellRing,
  Camera,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Download,
  FileText,
  ImagePlus,
  LayoutDashboard,
  Leaf,
  LoaderCircle,
  LogOut,
  Minus,
  MoreHorizontal,
  Plus,
  QrCode,
  Search,
  Scale,
  Settings2,
  Sparkles,
  SwitchCamera,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  WalletCards,
  X,
  Zap,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { NewPatientPageView } from '@/app/components/new-patient-page';
import { PatientQrCard } from '@/app/components/patient-qr-card';

type ScheduleItem = {
  id: string;
  patientId: string;
  time: string;
  name: string;
  status: string;
  used: number;
  total: number;
};

type Patient = {
  id: string;
  name: string;
  phone: string | null;
  used: number;
  total: number;
  qrValue?: string | null;
  attendedToday?: boolean;
};

type DashboardData = {
  schedule: ScheduleItem[];
  patients: Patient[];
  stats: { today: number; checkedIn: number; completed: number; patients: number };
  demo?: boolean;
};

type View = 'scanner' | 'today' | 'patients' | 'new-patient' | 'calendar' | 'supplements';

const navItems: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'scanner', label: 'Escanear QR', icon: Camera },
  { id: 'today', label: 'Hoy', icon: LayoutDashboard },
  { id: 'patients', label: 'Pacientes', icon: Users },
  { id: 'new-patient', label: 'Registrar Paciente', icon: UserPlus },
  { id: 'calendar', label: 'Agenda', icon: CalendarDays },
  { id: 'supplements', label: 'Suplementos', icon: Leaf },
];

const statusLabels: Record<string, { label: string; className: string }> = {
  scheduled: { label: 'Programada', className: 'bg-slate-100 text-slate-700' },
  checked_in: { label: 'Llegó', className: 'bg-cyan-100 text-cyan-800' },
  in_session: { label: 'En atención', className: 'bg-amber-100 text-amber-800' },
  completed: { label: 'Completada', className: 'bg-emerald-100 text-emerald-800' },
  cancelled: { label: 'Cancelada', className: 'bg-red-100 text-red-700' },
  no_show: { label: 'No asistió', className: 'bg-orange-100 text-orange-800' },
};

function playAlarmChime() {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now);
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.15);
    gain1.gain.setValueAtTime(0.25, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.5);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(880, now + 0.18);
    osc2.frequency.exponentialRampToValueAtTime(1174.66, now + 0.35);
    gain2.gain.setValueAtTime(0.2, now + 0.18);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.18);
    osc2.stop(now + 0.8);
  } catch {}
}

export function AdminDashboard({ user }: { user: { name: string; email: string } }) {
  const [view, setView] = useState<View>('scanner');
  const [data, setData] = useState<DashboardData | null>(null);
  const [patientOpen, setPatientOpen] = useState<Patient | null>(null);
  const [supplementOpen, setSupplementOpen] = useState(false);
  const [alarmsOpen, setAlarmsOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notifPermission, setNotifPermission] = useState<string>('default');
  const [dismissedAlarms, setDismissedAlarms] = useState<Record<string, boolean>>({});
  const [nowDate, setNowDate] = useState(new Date());

  async function refresh() {
    const response = await fetch('/api/admin/dashboard');
    if (response.ok) setData((await response.json()) as DashboardData);
  }

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPermission(Notification.permission);
    }
    const timer = setInterval(() => {
      setNowDate(new Date());
    }, 20000);
    return () => clearInterval(timer);
  }, []);

  async function requestNotificationPermission() {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        new Notification('Quiropraxia León Universal', {
          body: '¡Alarmas activadas! Te avisaremos cuando una cita esté próxima.',
        });
      }
    }
  }

  const upcomingAppointments = useMemo(() => {
    if (!data?.schedule) return [];
    return data.schedule
      .map((item) => {
        const [h, m] = item.time.split(':').map(Number);
        if (isNaN(h) || isNaN(m)) return null;
        const appDate = new Date();
        appDate.setHours(h, m, 0, 0);
        const diffMinutes = Math.round((appDate.getTime() - nowDate.getTime()) / 60000);
        return {
          ...item,
          diffMinutes,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.diffMinutes - b.diffMinutes);
  }, [data?.schedule, nowDate]);

  const activeAlerts = useMemo(() => {
    return upcomingAppointments.filter(
      (item) =>
        item.status === 'scheduled' &&
        item.diffMinutes >= -15 &&
        item.diffMinutes <= 25 &&
        !dismissedAlarms[item.id]
    );
  }, [upcomingAppointments, dismissedAlarms]);

  const alertedIdsRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    for (const alert of activeAlerts) {
      if (!alertedIdsRef.current[alert.id]) {
        alertedIdsRef.current[alert.id] = true;
        if (soundEnabled) {
          playAlarmChime();
        }
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          new Notification(`Cita próxima: ${alert.name}`, {
            body: `Cita a las ${alert.time} (${alert.diffMinutes <= 0 ? '¡Es la hora de atención!' : `en ${alert.diffMinutes} min`}).`,
          });
        }
      }
    }
  }, [activeAlerts, soundEnabled]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/admin/dashboard', { signal: controller.signal })
      .then(async (response): Promise<DashboardData | null> =>
        response.ok ? ((await response.json()) as DashboardData) : null,
      )
      .then((nextData) => {
        if (nextData) setData(nextData);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const title = navItems.find((item) => item.id === view)?.label ?? 'Hoy';

  return (
    <SidebarProvider>
      <Sidebar collapsible="offcanvas" className="border-r-0">
        <SidebarHeader className="px-4 pb-3 pt-4">
          <div className="flex items-center gap-3 px-1">
            <span className="grid size-10 place-items-center rounded-2xl bg-cyan-300 text-slate-950 shadow-sm">
              <Sparkles className="size-5" />
            </span>
            <div>
              <p className="text-[0.72rem] font-bold uppercase tracking-[0.16em] text-sidebar-foreground/60">Quiropráctica</p>
              <p className="text-base font-black tracking-tight text-white">León Universal</p>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent className="pb-4">
          <SidebarGroup>
            <SidebarGroupLabel className="text-xs font-bold uppercase tracking-wider text-sidebar-foreground/60 px-3">Gestión</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton
                        isActive={!patientOpen && view === item.id}
                        onClick={() => {
                          setPatientOpen(null);
                          setView(item.id);
                        }}
                        className="h-11 rounded-xl px-3.5 text-[15px] font-bold tracking-normal gap-3 hover:bg-white/10"
                      >
                        <Icon className="size-5" />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="p-3">
          <div className="flex items-center justify-between rounded-2xl bg-sidebar-accent/80 p-2.5 border border-white/5 shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-cyan-300 text-sm font-black text-slate-950">
                {user.name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">Profesional</p>
                <p className="truncate text-[11px] text-sidebar-foreground/60">{user.email}</p>
              </div>
            </div>
            {/* oxlint-disable-next-line next/no-html-link-for-pages -- sign-out must be a top-level browser navigation */}
            <a
              href="/signout-with-chatgpt?return_to=%2F"
              title="Cerrar sesión"
              className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-sidebar-border bg-white/5 text-sidebar-foreground/80 hover:bg-white/15 hover:text-white transition"
            >
              <LogOut className="size-4" />
            </a>
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset className="min-w-0 bg-[#f5f8f8] text-[15px]">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-border bg-white/90 px-4 backdrop-blur-xl sm:px-7">
          <div className="flex items-center gap-3">
            <SidebarTrigger className="md:hidden" />
            {patientOpen && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPatientOpen(null)}
                className="mr-1 h-10 rounded-xl px-3.5 font-bold text-sm hover:bg-slate-100"
              >
                <ArrowLeft className="mr-1.5 size-4" /> Volver
              </Button>
            )}
            <div>
              <p className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.13em] text-muted-foreground">
                {patientOpen ? 'Expediente del paciente' : 'Panel profesional'}
              </p>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-950">{patientOpen ? patientOpen.name : title}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAlarmsOpen(true)}
              className={cn(
                'relative h-11 rounded-xl px-3.5 font-bold text-sm transition border',
                activeAlerts.length > 0
                  ? 'border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100 shadow-xs'
                  : 'border-border hover:bg-slate-100 text-slate-700'
              )}
            >
              {activeAlerts.length > 0 ? (
                <BellRing className="size-4.5 text-amber-600 animate-bounce" />
              ) : (
                <Bell className="size-4.5 text-cyan-800" />
              )}
              <span className="ml-1.5">Alarmas</span>
              {upcomingAppointments.filter((i) => i.status === 'scheduled').length > 0 && (
                <span
                  className={cn(
                    'ml-1 px-1.5 py-0.5 rounded-full text-xs font-black',
                    activeAlerts.length > 0
                      ? 'bg-rose-600 text-white animate-pulse'
                      : 'bg-slate-900 text-white'
                  )}
                >
                  {activeAlerts.length > 0
                    ? activeAlerts.length
                    : upcomingAppointments.filter((i) => i.status === 'scheduled').length}
                </span>
              )}
            </Button>

            {view === 'supplements' && !patientOpen && (
              <Button
                onClick={() => setSupplementOpen(true)}
                className="h-11 rounded-xl px-4 font-bold text-sm bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm flex items-center gap-2"
              >
                <Plus className="size-4.5" />
                <span>Registrar suplemento</span>
              </Button>
            )}

            {view !== 'scanner' && view !== 'new-patient' && view !== 'supplements' && !patientOpen && (
              <Button onClick={() => setView('new-patient')} className="h-11 rounded-xl px-4.5 font-bold text-sm flex items-center gap-2 shadow-sm">
                <UserPlus className="size-4.5" />
                <span>Nuevo paciente</span>
              </Button>
            )}
          </div>
        </header>

        {activeAlerts.length > 0 && (
          <div className="bg-amber-500 text-slate-950 px-4 py-2.5 sm:px-7 flex flex-wrap items-center justify-between gap-2 shadow-sm border-b border-amber-600 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-black">
              <BellRing className="size-4 animate-bounce shrink-0" />
              <span>
                ¡Alarma de Cita Hoy! {activeAlerts[0].name} tiene cita a las{' '}
                <u className="font-extrabold">{activeAlerts[0].time}</u>{' '}
                ({activeAlerts[0].diffMinutes <= 0 ? '¡Es la hora de atención!' : `falta ${activeAlerts[0].diffMinutes} min`}).
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPatientOpen({
                    id: activeAlerts[0].patientId,
                    name: activeAlerts[0].name,
                    phone: null,
                    used: activeAlerts[0].used,
                    total: activeAlerts[0].total,
                  });
                }}
                className="h-8 bg-white text-slate-900 border-none font-bold text-xs hover:bg-white/90 rounded-lg"
              >
                Ver Expediente
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setDismissedAlarms((prev) => ({ ...prev, [activeAlerts[0].id]: true }))
                }
                className="h-8 text-xs font-bold text-slate-900 hover:bg-amber-600/30 rounded-lg px-2"
              >
                <X className="size-3.5 mr-1" /> Silenciar
              </Button>
            </div>
          </div>
        )}

        <div className="mx-auto w-full max-w-[1240px] p-4 sm:p-7">
          {!data ? (
            <div className="grid min-h-[55vh] place-items-center text-muted-foreground">
              <div className="text-center">
                <LoaderCircle className="mx-auto size-8 animate-spin text-cyan-700" />
                <p className="mt-3 font-medium">Preparando el panel…</p>
              </div>
            </div>
          ) : (
            patientOpen ? (
              <PatientRecordPage
                key={patientOpen.id}
                patient={patientOpen}
                onBack={() => { setPatientOpen(null); setView('patients'); }}
                onDeleted={() => { setPatientOpen(null); setView('patients'); void refresh(); }}
                onSaved={() => void refresh()}
              />
            ) : (
            <>
              {view === 'scanner' && <QrScannerView onRegistered={() => void refresh()} patients={data.patients} />}
              {view === 'today' && (
                <TodayView
                  data={data}
                  onStatusChange={async (id, status) => {
                    const response = await fetch('/api/admin/appointments', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ appointmentId: id, status }),
                    });
                    if (response.ok) {
                      setData((current) =>
                        current
                          ? {
                              ...current,
                              schedule: current.schedule.map((item) =>
                                item.id === id
                                  ? {
                                      ...item,
                                      status,
                                      used:
                                        status === 'completed' && item.status !== 'completed'
                                          ? Math.min(item.total, item.used + 1)
                                          : item.used,
                                    }
                                  : item,
                              ),
                            }
                          : current,
                      );
                    }
                  }}
                  onPatient={setPatientOpen}
                />
              )}
              {view === 'patients' && (
                <PatientsView
                  patients={data.patients}
                  onPatient={setPatientOpen}
                  onNew={() => setView('new-patient')}
                  onDeleted={() => void refresh()}
                />
              )}
              {view === 'new-patient' && (
                <NewPatientPageView
                  onSaved={() => void refresh()}
                  onFinished={(patient) => {
                    void refresh();
                    setPatientOpen(patient);
                  }}
                  onViewPatients={() => {
                    void refresh();
                    setView('patients');
                  }}
                />
              )}
              {view === 'calendar' && <CalendarView schedule={data.schedule} />}
              {view === 'supplements' && (
                <SupplementsView patients={data.patients} onNew={() => setSupplementOpen(true)} />
              )}
            </>
            )
          )}
        </div>
      </SidebarInset>

      <SupplementDialog
        patients={data?.patients ?? []}
        open={supplementOpen}
        onOpenChange={setSupplementOpen}
      />

      <AlarmsDialog
        open={alarmsOpen}
        onOpenChange={setAlarmsOpen}
        appointments={upcomingAppointments}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((prev) => !prev)}
        onTestSound={playAlarmChime}
        notifPermission={notifPermission}
        onRequestNotif={requestNotificationPermission}
        onSelectPatient={(item) => {
          setPatientOpen({
            id: item.patientId,
            name: item.name,
            phone: null,
            used: item.used,
            total: item.total,
          });
        }}
      />
    </SidebarProvider>
  );
}

function AlarmsDialog({
  open,
  onOpenChange,
  appointments,
  soundEnabled,
  onToggleSound,
  onTestSound,
  notifPermission,
  onRequestNotif,
  onSelectPatient,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointments: (ScheduleItem & { diffMinutes: number })[];
  soundEnabled: boolean;
  onToggleSound: () => void;
  onTestSound: () => void;
  notifPermission: string;
  onRequestNotif: () => void;
  onSelectPatient: (item: ScheduleItem) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-[1.75rem] p-6 sm:p-7">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-xl bg-cyan-100 text-cyan-900">
              <BellRing className="size-5 text-cyan-800" />
            </span>
            <div>
              <DialogTitle className="text-xl font-black text-slate-950">Alarmas y Citas de Hoy</DialogTitle>
              <DialogDescription>
                Alertas sonoras y avisos de llegada de pacientes programados para hoy.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Controles de Sonido y Notificaciones */}
        <div className="grid gap-2 sm:grid-cols-2 pt-2">
          <div className="flex items-center justify-between p-3 rounded-2xl bg-muted/60 border">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              {soundEnabled ? <Volume2 className="size-4 text-emerald-700" /> : <VolumeX className="size-4 text-slate-400" />}
              <span>{soundEnabled ? 'Sonido activado' : 'Sonido silenciado'}</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={onToggleSound}
              className="h-8 rounded-lg text-xs font-bold px-2.5 bg-white"
            >
              {soundEnabled ? 'Silenciar' : 'Activar'}
            </Button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-muted/60 border">
            <span className="text-xs font-bold text-slate-700">Probar sonido:</span>
            <Button
              size="sm"
              variant="outline"
              onClick={onTestSound}
              className="h-8 rounded-lg text-xs font-bold px-3 bg-white"
            >
              🔔 Probar chime
            </Button>
          </div>
        </div>

        {/* Permiso de notificaciones del navegador */}
        <div className="rounded-2xl p-3.5 border bg-cyan-50/60 border-cyan-100 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold text-cyan-950">Avisos en segundo plano (PC / Móvil)</p>
            <p className="text-[11px] text-cyan-800">
              {notifPermission === 'granted'
                ? '✅ Notificaciones del navegador habilitadas.'
                : 'Recibe alertas emergentes aunque la pestaña esté minimizada.'}
            </p>
          </div>
          {notifPermission !== 'granted' && (
            <Button
              size="sm"
              onClick={onRequestNotif}
              className="h-8 text-xs font-bold rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white shrink-0"
            >
              Permitir
            </Button>
          )}
        </div>

        {/* Lista de citas de hoy con cuenta regresiva */}
        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Agenda del Día ({appointments.length} citas registradas)
          </p>
          {appointments.length === 0 ? (
            <div className="text-center py-6 text-sm text-muted-foreground bg-muted/30 rounded-2xl border border-dashed">
              No hay citas programadas para el día de hoy.
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
              {appointments.map((item) => {
                const isImminent = item.status === 'scheduled' && item.diffMinutes >= -15 && item.diffMinutes <= 25;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex items-center justify-between p-3 rounded-xl border transition',
                      isImminent
                        ? 'bg-amber-50/90 border-amber-300 shadow-xs ring-1 ring-amber-400'
                        : item.status === 'completed'
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : item.status === 'checked_in'
                        ? 'bg-cyan-50/60 border-cyan-200'
                        : 'bg-white border-slate-200'
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-black text-sm text-slate-900 bg-slate-100 px-2 py-1 rounded-lg">
                        {item.time}
                      </span>
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            onOpenChange(false);
                            onSelectPatient(item);
                          }}
                          className="font-bold text-sm text-left text-slate-900 hover:text-cyan-800 hover:underline block truncate max-w-[180px] sm:max-w-xs"
                        >
                          {item.name}
                        </button>
                        <span className="text-[11px] text-muted-foreground block">
                          Sesión {item.used} de {item.total}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      {item.status === 'completed' ? (
                        <Badge className="bg-emerald-600 text-white text-[10px] font-bold">
                          Atendido
                        </Badge>
                      ) : item.status === 'checked_in' ? (
                        <Badge className="bg-cyan-600 text-white text-[10px] font-bold">
                          En sala
                        </Badge>
                      ) : item.diffMinutes <= 0 && item.diffMinutes >= -15 ? (
                        <Badge className="bg-rose-600 text-white text-[10px] font-black animate-pulse">
                          ¡Hora de cita!
                        </Badge>
                      ) : item.diffMinutes > 0 && item.diffMinutes <= 60 ? (
                        <Badge className="bg-amber-500 text-white text-[10px] font-black">
                          En {item.diffMinutes} min
                        </Badge>
                      ) : item.diffMinutes > 60 ? (
                        <span className="text-xs font-semibold text-slate-500">
                          En {(item.diffMinutes / 60).toFixed(1)} h
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Hace {Math.abs(item.diffMinutes)} min
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

type CheckInResult = {
  patientId: string;
  name: string;
  checkedInAt: string;
  appointmentTime: string;
  used: number;
  total: number;
  alreadyRegistered?: boolean;
  walkIn?: boolean;
  demo?: boolean;
};

function QrScannerView({
  onRegistered,
  patients = [],
}: {
  onRegistered: () => void;
  patients?: Patient[];
}) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [hasFlash, setHasFlash] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [supportsZoom, setSupportsZoom] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [cameraIndex, setCameraIndex] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const currentStreamRef = useRef<MediaStream | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {}
      wakeLockRef.current = null;
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      try {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      } catch {}
    }
  }, []);

  const stopCamera = useCallback(() => {
    void releaseWakeLock();
    if (currentStreamRef.current) {
      for (const track of currentStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {}
      }
      currentStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setFlashOn(false);
    setZoom(1);
    setSupportsZoom(false);
  }, [releaseWakeLock]);

  const registerQr = useCallback(
    async (qrValue: string) => {
      const trimmed = qrValue.trim();
      if (!trimmed || busyRef.current) return;
      busyRef.current = true;
      setProcessing(true);
      setError('');

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      try {
        const response = await fetch('/api/admin/check-in', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qrValue: trimmed }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        const body = (await response.json()) as CheckInResult & { error?: string };
        if (!response.ok) throw new Error(body.error || 'No se pudo registrar la llegada.');

        stopCamera();
        setResult(body);
        onRegistered();
      } catch (requestError) {
        clearTimeout(timer);
        const isAbort = (requestError as Error).name === 'AbortError';
        const msg = isAbort
          ? 'Tiempo de espera agotado al conectar con el servidor.'
          : ((requestError as Error).message || 'No se pudo registrar la llegada.');
        setError(msg);
      } finally {
        setProcessing(false);
        // Cooldown before scanning another code
        setTimeout(() => {
          busyRef.current = false;
        }, 1800);
      }
    },
    [onRegistered, stopCamera],
  );

  const startCamera = useCallback(async (preferredDeviceId?: string) => {
    setError('');

    // Stop any existing stream
    if (currentStreamRef.current) {
      for (const t of currentStreamRef.current.getTracks()) {
        try { t.stop(); } catch {}
      }
      currentStreamRef.current = null;
    }

    if (!navigator?.mediaDevices?.getUserMedia) {
      setError('Este navegador no tiene acceso a la cámara. Usa Safari en iPhone o Chrome en Android.');
      return;
    }

    const savedCam = typeof localStorage !== 'undefined' ? localStorage.getItem('quiropraxia_preferred_cam') : null;
    let targetId = preferredDeviceId || savedCam || undefined;

    // Enumerate devices first to prioritize the MAIN 1x camera (avoiding ultra-wide 0.5x fixed focus lenses)
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      const rearCams = videoInputs.filter((d) => {
        const l = d.label.toLowerCase();
        return !l.includes('front') && !l.includes('delantera') && !l.includes('selfie') && !l.includes('user');
      });

      const rearList = rearCams.length > 0 ? rearCams : videoInputs;

      // If no explicit targetId and labels are available, pick the 1x main camera
      if (!targetId && rearList.some((d) => d.label)) {
        const mainCam = rearList.find((d) => {
          const l = d.label.toLowerCase();
          return (l.includes('0') || l.includes('main') || l.includes('principal') || l.includes('1x')) &&
                 !l.includes('wide') && !l.includes('ultra') && !l.includes('macro');
        }) || rearList.find((d) => {
          const l = d.label.toLowerCase();
          return !l.includes('wide') && !l.includes('ultra') && !l.includes('macro');
        }) || rearList[0];

        if (mainCam?.deviceId) {
          targetId = mainCam.deviceId;
        }
      }
    } catch {}

    const attempts: MediaStreamConstraints[] = [
      targetId
        ? { video: { deviceId: { exact: targetId }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }
        : { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
      { video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
      { video: { facingMode: 'environment' }, audio: false },
      { video: true, audio: false },
    ];

    let acquiredStream: MediaStream | null = null;
    let lastErr: unknown = null;

    for (const constraints of attempts) {
      try {
        acquiredStream = await navigator.mediaDevices.getUserMedia(constraints);
        if (acquiredStream) break;
      } catch (attemptErr) {
        lastErr = attemptErr;
        const errName = (attemptErr as Error)?.name || '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          break;
        }
      }
    }

    if (!acquiredStream) {
      console.error('Camera stream error:', lastErr);
      const errName = (lastErr as Error)?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setError('Permiso de cámara denegado. En iPhone: Ajustes > Safari > Cámara > Permitir. En Android: toca el candado junto a la URL y permite la Cámara.');
      } else {
        setError('No se pudo activar la cámara. Revisa los permisos o usa la búsqueda manual a la derecha.');
      }
      setCameraOpen(false);
      return;
    }

    // Keep phone awake
    void requestWakeLock();

    // Enable continuous autofocus & exposure if supported by device
    const track = acquiredStream.getVideoTracks()[0];
    if (track && typeof (track as any).getCapabilities === 'function') {
      try {
        const caps = (track as any).getCapabilities() || {};
        if (caps.torch) {
          setHasFlash(true);
        }
        if (caps.zoom && caps.zoom.max > 1) {
          setSupportsZoom(true);
        }
        const adv: any = {};
        if (caps.focusMode && caps.focusMode.includes('continuous')) {
          adv.focusMode = 'continuous';
        }
        if (caps.exposureMode && caps.exposureMode.includes('continuous')) {
          adv.exposureMode = 'continuous';
        }
        if (Object.keys(adv).length > 0) {
          await (track as any).applyConstraints({ advanced: [adv] });
        }
      } catch {}
    }

    currentStreamRef.current = acquiredStream;
    setCameraOpen(true);

    // Direct bind to video element to avoid delay or black screen
    if (videoRef.current) {
      videoRef.current.srcObject = acquiredStream;
      videoRef.current.setAttribute('playsinline', 'true');
      videoRef.current.setAttribute('webkit-playsinline', 'true');
      videoRef.current.muted = true;
      videoRef.current.autoplay = true;
      void videoRef.current.play().catch(() => {});
    }

    // List available cameras for switching lenses
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      const rearCams = videoInputs.filter((d) => {
        const l = d.label.toLowerCase();
        return !l.includes('front') && !l.includes('delantera') && !l.includes('selfie') && !l.includes('user');
      });
      const rearList = rearCams.length > 0 ? rearCams : videoInputs;
      const list = rearList.map((d, idx) => {
        let name = `Lente ${idx + 1}`;
        const l = d.label.toLowerCase();
        if (l.includes('0') || l.includes('main') || l.includes('principal') || l.includes('1x')) {
          name = `Lente ${idx + 1} (Principal 1x)`;
        } else if (l.includes('ultra') || l.includes('wide')) {
          name = `Lente ${idx + 1} (Gran Angular)`;
        } else if (d.label && d.label.length < 25) {
          name = d.label;
        }
        return { id: d.deviceId, label: name };
      });
      setCameras(list);

      // Align cameraIndex with current active stream
      if (track) {
        const activeSettings = track.getSettings?.();
        if (activeSettings?.deviceId) {
          const matchIdx = list.findIndex((c) => c.id === activeSettings.deviceId);
          if (matchIdx !== -1) setCameraIndex(matchIdx);
        }
      }
    } catch {}
  }, [requestWakeLock]);

  const triggerRefocus = useCallback(async () => {
    if (!currentStreamRef.current) return;
    const track = currentStreamRef.current.getVideoTracks()[0];
    if (track && typeof (track as any).applyConstraints === 'function') {
      try {
        const caps = (track as any).getCapabilities?.() || {};
        // Trigger hardware autofocus sweep
        if (caps.focusMode?.includes('single-shot')) {
          await (track as any).applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
          setTimeout(() => {
            if (caps.focusMode?.includes('continuous')) {
              void (track as any).applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
            }
          }, 350);
        } else if (caps.focusMode?.includes('continuous')) {
          await (track as any).applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
        }
      } catch {}
    }
  }, []);

  const switchCamera = useCallback(async () => {
    if (cameras.length <= 1) {
      void startCamera();
      return;
    }
    const nextIdx = (cameraIndex + 1) % cameras.length;
    setCameraIndex(nextIdx);
    const chosenId = cameras[nextIdx].id;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('quiropraxia_preferred_cam', chosenId);
    }
    await startCamera(chosenId);
  }, [cameraIndex, cameras, startCamera]);

  const toggleZoom = useCallback(async () => {
    if (!currentStreamRef.current) return;
    const track = currentStreamRef.current.getVideoTracks()[0];
    if (track && typeof (track as any).applyConstraints === 'function') {
      try {
        const caps = (track as any).getCapabilities?.() || {};
        const maxZ = caps.zoom?.max || 2;
        const nextZoom = zoom === 1 ? Math.min(2, maxZ) : 1;
        await (track as any).applyConstraints({ advanced: [{ zoom: nextZoom }] });
        setZoom(nextZoom);
      } catch {}
    }
  }, [zoom]);

  const toggleTorch = useCallback(async () => {
    if (!currentStreamRef.current) return;
    const track = currentStreamRef.current.getVideoTracks()[0];
    if (track && typeof (track as any).applyConstraints === 'function') {
      try {
        const nextState = !flashOn;
        await (track as any).applyConstraints({ advanced: [{ torch: nextState }] });
        setFlashOn(nextState);
      } catch {}
    }
  }, [flashOn]);

  useEffect(() => {
    const context = document.modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    void Promise.resolve(
      context.registerTool(
        {
          name: 'start_patient_qr_scan',
          title: 'Abrir lector de pacientes',
          description: 'Abre la cámara del panel para escanear la tarjeta QR que presenta un paciente.',
          inputSchema: { type: 'object', properties: {}, additionalProperties: false },
          annotations: { readOnlyHint: true, untrustedContentHint: false },
          async execute() {
            setResult(null);
            setError('');
            void startCamera();
            containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return { status: 'scanner_opened' };
          },
        },
        { signal: lifecycle.signal },
      ),
    ).catch(() => undefined);
    return () => lifecycle.abort();
  }, [startCamera]);

  // Bind video stream whenever camera is opened
  useEffect(() => {
    if (cameraOpen && videoRef.current && currentStreamRef.current) {
      const video = videoRef.current;
      video.srcObject = currentStreamRef.current;
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      video.muted = true;
      video.autoplay = true;
      void video.play().catch(() => {});
    }
  }, [cameraOpen]);

  // Continuous scanning loop (NEVER stops the camera stream or turns the video black)
  useEffect(() => {
    if (!cameraOpen) return;
    let cancelled = false;

    let detectorInstance: any = null;
    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        detectorInstance = new (window as any).BarcodeDetector({ formats: ['qr_code'] });
      } catch {}
    }

    async function scanFrame(): Promise<string | null> {
      const vid = videoRef.current;
      if (!vid || vid.readyState < 2 || vid.videoWidth === 0) return null;

      // 1. Hardware accelerated native BarcodeDetector (instant on Android Chrome)
      if (detectorInstance) {
        try {
          const codes = await detectorInstance.detect(vid);
          if (codes && codes.length > 0) {
            return codes[0].rawValue || codes[0].data || null;
          }
        } catch {}
      }

      // 2. QrScanner.scanImage fallback
      try {
        const res = await QrScanner.scanImage(vid, {
          returnDetailedScanResult: true,
          alsoTryWithoutScanRegion: true,
        });
        return typeof res === 'string' ? res : res?.data || null;
      } catch {
        return null;
      }
    }

    const interval = setInterval(async () => {
      if (cancelled || busyRef.current) return;
      try {
        const raw = await scanFrame();
        if (raw && !busyRef.current && !cancelled) {
          try {
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              navigator.vibrate([60, 40, 60]);
            }
          } catch {}
          void registerQr(raw);
        }
      } catch {}
    }, 90);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [cameraOpen, registerQr]);

  // Cleanup only on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  function reset() {
    stopCamera();
    setResult(null);
    setError('');
    setManualInput('');
  }

  return (
    <div ref={containerRef} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="overflow-hidden rounded-[2rem] border-0 bg-slate-950 text-white shadow-xl">
        <CardContent className="relative grid min-h-[520px] sm:min-h-[620px] place-items-center p-3.5 sm:p-9 text-center overflow-hidden">
          {result ? (
            <div className="w-full max-w-lg">
              <span className={`mx-auto grid size-24 place-items-center rounded-full ${result.alreadyRegistered ? 'bg-amber-300 text-amber-950' : 'bg-emerald-300 text-emerald-950'}`}>
                {result.alreadyRegistered ? <Clock3 className="size-11" /> : <Check className="size-12 stroke-[3]" />}
              </span>
              <p className={`mt-8 text-sm font-bold uppercase tracking-[0.18em] ${result.alreadyRegistered ? 'text-amber-300' : 'text-emerald-300'}`}>
                {result.alreadyRegistered ? 'Asistencia ya registrada hoy' : '¡Llegada registrada con éxito!'}
              </p>
              <h2 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl capitalize">{result.name}</h2>
              <div className="mx-auto mt-7 grid max-w-md grid-cols-2 gap-3 text-left">
                <div className="rounded-2xl bg-white/10 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-white/55">Hora</p>
                  <p className="mt-2 text-xl font-black text-cyan-300">{result.appointmentTime}</p>
                </div>
                <div className="rounded-2xl bg-white/10 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-white/55">Sesiones</p>
                  <p className="mt-2 text-xl font-black text-emerald-300">{result.used} de {result.total}</p>
                </div>
              </div>
              {result.walkIn && <p className="mx-auto mt-4 max-w-md rounded-xl bg-cyan-300/15 px-4 py-3 text-sm text-cyan-100">No tenía cita agendada para hoy; se registró como llegada espontánea.</p>}
              <Button onClick={reset} className="mt-8 h-14 rounded-2xl bg-white px-7 text-base font-black text-slate-950 hover:bg-white/90 shadow-lg">
                <QrCode className="size-5 mr-2" /> Escanear otro paciente
              </Button>
            </div>
          ) : cameraOpen ? (
            <div className="w-full max-w-md mx-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-1">
                <div className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-emerald-400 animate-ping" />
                  <p className="text-xs font-black uppercase tracking-wider text-cyan-300">Cámara Activa</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {supportsZoom && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void toggleZoom()}
                      className={`h-7 sm:h-8 rounded-lg px-2 text-xs font-bold border-white/20 ${zoom > 1 ? 'bg-cyan-400 text-slate-950 font-black' : 'bg-white/10 text-white'}`}
                      title="Zoom 2x"
                    >
                      {zoom > 1 ? '2x' : '1x'}
                    </Button>
                  )}
                  {hasFlash && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void toggleTorch()}
                      className={`h-7 sm:h-8 rounded-lg px-2 text-xs font-bold border-white/20 ${flashOn ? 'bg-amber-400 text-slate-950 font-black' : 'bg-white/10 text-white'}`}
                    >
                      <Zap className="size-3 mr-1" /> {flashOn ? 'Luz ON' : 'Luz'}
                    </Button>
                  )}
                  {cameras.length > 1 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void switchCamera()}
                      className="h-7 sm:h-8 rounded-lg px-2 text-xs font-bold border-white/20 bg-white/10 text-white hover:bg-white/20"
                      title="Cambiar lente (1x Principal o Gran Angular)"
                    >
                      <SwitchCamera className="size-3 mr-1" />
                      {cameras[cameraIndex]?.label ? (cameras[cameraIndex].label.includes('Principal') ? 'Lente 1x' : 'Gran Angular') : `Lente ${cameraIndex + 1}`}
                    </Button>
                  )}
                </div>
              </div>
              <h2 className="text-xl sm:text-2xl font-black">Apunta al QR del paciente</h2>
              <p className="text-xs text-white/60 mt-0.5">Escaneo 100% automático en pantalla</p>
              <div
                onClick={() => void triggerRefocus()}
                className="relative mx-auto mt-3 w-full max-w-[340px] aspect-square rounded-2xl sm:rounded-[1.75rem] overflow-hidden border-2 border-cyan-300/60 bg-black shadow-2xl cursor-pointer"
                title="Toca para re-enfocar"
              >
                <video
                  ref={videoRef}
                  className="w-full h-full object-cover mx-auto block bg-black"
                  autoPlay
                  playsInline
                  muted
                />
                {/* Visual scan frame guide with clean corner brackets */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-3 sm:p-4">
                  <div className="w-full h-full max-w-[200px] max-h-[200px] rounded-2xl relative">
                    <span className="absolute top-0 left-0 size-6 border-t-[3px] border-l-[3px] border-cyan-300 rounded-tl-xl" />
                    <span className="absolute top-0 right-0 size-6 border-t-[3px] border-r-[3px] border-cyan-300 rounded-tr-xl" />
                    <span className="absolute bottom-0 left-0 size-6 border-b-[3px] border-l-[3px] border-cyan-300 rounded-bl-xl" />
                    <span className="absolute bottom-0 right-0 size-6 border-b-[3px] border-r-[3px] border-cyan-300 rounded-br-xl" />
                  </div>
                </div>
                {processing && (
                  <div className="absolute inset-0 grid place-items-center bg-slate-950/85 backdrop-blur-xs">
                    <div className="text-center space-y-2">
                      <LoaderCircle className="size-11 animate-spin text-cyan-300 mx-auto" />
                      <p className="text-sm font-bold text-cyan-200">Verificando paciente...</p>
                    </div>
                  </div>
                )}
              </div>
              <div className="mt-2.5 flex flex-col items-center gap-1 text-[11px] text-white/50 px-2 text-center">
                <span>💡 Toca el video para re-enfocar si está borroso</span>
                {cameras.length > 1 && <span>Si la imagen se ve lejos, pulsa arriba el botón de Lente</span>}
              </div>
              <div className="mt-4 flex items-center justify-center">
                <Button variant="outline" onClick={stopCamera} className="h-10 rounded-xl border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white px-6 font-bold text-sm">
                  Cerrar cámara
                </Button>
              </div>
            </div>
          ) : (
            <div>
              <span className="mx-auto grid size-24 place-items-center rounded-[2rem] bg-cyan-300 text-slate-950 shadow-lg shadow-cyan-300/20">
                <Camera className="size-11" />
              </span>
              <p className="mt-8 text-sm font-bold uppercase tracking-[0.18em] text-cyan-300">Control de asistencia</p>
              <h2 className="mt-3 text-4xl font-black tracking-tight">Escanea la tarjeta del paciente</h2>
              <p className="mx-auto mt-4 max-w-md text-base leading-7 text-white/65">
                Apunta con la cámara al código QR de la tarjeta digital o impresa. El escaneo es 100% automático al colocar el código frente a la cámara.
              </p>
              <div className="mt-8 flex justify-center">
                <Button
                  onClick={() => void startCamera()}
                  className="h-14 w-full sm:w-auto rounded-2xl bg-cyan-300 px-9 text-base font-black text-slate-950 hover:bg-cyan-200 shadow-lg shadow-cyan-300/25"
                >
                  <Camera className="size-5 mr-2" /> Abrir cámara
                </Button>
              </div>
            </div>
          )}
          {error && (
            <div role="alert" className="absolute bottom-3 inset-x-3 sm:inset-x-6 mx-auto max-w-md rounded-2xl bg-red-950/95 border border-red-500/50 p-3.5 text-xs sm:text-sm font-semibold text-red-100 shadow-2xl backdrop-blur-md text-left space-y-1">
              <div className="flex items-center justify-between text-red-300 font-bold">
                <span>Aviso de cámara</span>
                <button onClick={() => setError('')} className="text-red-300 hover:text-white text-xs px-2 py-0.5 rounded bg-white/10">Cerrar</button>
              </div>
              <p className="leading-snug">{error}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="space-y-4">
        {/* Manual check-in card */}
        <Card className="rounded-3xl border-0 shadow-sm bg-white">
          <CardContent className="p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-cyan-700 text-white shadow-xs">
                <Search className="size-4" />
              </span>
              <div>
                <h3 className="font-black text-sm text-slate-900">Registro Manual</h3>
                <p className="text-xs text-muted-foreground">Alternativa rápida sin cámara</p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualInput.trim()) {
                  void registerQr(manualInput.trim());
                }
              }}
              className="space-y-2.5"
            >
              <Input
                placeholder="Nombre, teléfono o código..."
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                className="h-10 text-xs sm:text-sm rounded-xl"
              />

              <Button
                type="submit"
                disabled={!manualInput.trim() || processing}
                className="w-full h-10 rounded-xl font-bold text-xs bg-slate-900 text-white hover:bg-slate-800"
              >
                {processing ? <LoaderCircle className="size-4 animate-spin mr-1.5" /> : <Check className="size-4 mr-1.5" />}
                Registrar Llegada
              </Button>
            </form>

            {patients.length === 0 ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
                <strong className="font-bold">0 pacientes en esta base de datos</strong>
                <p className="text-[11px] text-amber-800 leading-tight">
                  Para que el QR funcione, el paciente debe estar registrado en este servidor (pestaña <strong>Nuevo Paciente</strong>).
                </p>
              </div>
            ) : (
              <div className="pt-2 border-t space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 font-bold">
                  <span>Pacientes en Sistema ({patients.length})</span>
                  <span className="text-[10px] text-slate-400">Clic en Llegó</span>
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                  {patients
                    .filter((p) => {
                      if (!manualInput.trim()) return true;
                      const q = manualInput.toLowerCase();
                      return (
                        p.name.toLowerCase().includes(q) ||
                        (p.phone && p.phone.includes(q)) ||
                        p.id.toLowerCase().includes(q)
                      );
                    })
                    .slice(0, manualInput.trim() ? 8 : 4)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200/80 hover:bg-cyan-50 transition text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <strong className="block truncate text-slate-900 capitalize font-bold">{p.name}</strong>
                          <span className="text-[11px] text-slate-500">Sesiones: {p.used}/{p.total}</span>
                        </div>
                        <Button
                          size="sm"
                          disabled={processing}
                          onClick={() => void registerQr(p.qrValue || p.id)}
                          className="h-7 px-2.5 text-[11px] font-bold bg-cyan-700 hover:bg-cyan-800 text-white rounded-lg shrink-0"
                        >
                          Llegó
                        </Button>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* How it works card */}
        <Card className="rounded-3xl border-0 shadow-sm bg-white">
          <CardContent className="p-5">
            <p className="text-xs font-black uppercase tracking-wider text-cyan-900">¿Cómo funciona?</p>
            <ol className="mt-3 space-y-3 text-xs leading-5 text-slate-600">
              <li className="flex gap-2.5">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-slate-900 text-[10px] font-black text-white">1</span>
                <span><strong>Con cámara de celular:</strong> El paciente o personal abre la cámara de su celular y apunta al QR. Al tocar el enlace, se registra de inmediato.</span>
              </li>
              <li className="flex gap-2.5">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-slate-900 text-[10px] font-black text-white">2</span>
                <span><strong>Con lector del panel:</strong> Pulsa <em>Abrir cámara</em> y muestra la tarjeta.</span>
              </li>
              <li className="flex gap-2.5">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-slate-900 text-[10px] font-black text-white">3</span>
                <span><strong>Manual:</strong> Si la cámara no responde, escribe el nombre del paciente arriba y pulsa <em>Llegó</em>.</span>
              </li>
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function TodayView({
  data,
  onStatusChange,
  onPatient,
}: {
  data: DashboardData;
  onStatusChange: (id: string, status: string) => Promise<void>;
  onPatient: (patient: Patient) => void;
}) {
  const cards = [
    { label: 'Citas de hoy', value: data.stats.today, icon: CalendarDays, tone: 'bg-slate-950 text-white' },
    { label: 'Ya llegaron', value: data.stats.checkedIn, icon: Clock3, tone: 'bg-cyan-100 text-cyan-950' },
    { label: 'Completadas', value: data.stats.completed, icon: CheckCircle2, tone: 'bg-emerald-100 text-emerald-950' },
    { label: 'Pacientes', value: data.stats.patients, icon: Users, tone: 'bg-white text-slate-950' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <p className="text-base font-bold text-cyan-800">Resumen diario</p>
          <h2 className="mt-1 text-3xl sm:text-4xl font-black tracking-tight text-slate-950">Tu consulta, de un vistazo.</h2>
        </div>
        <p className="text-base font-semibold text-slate-600">
          {new Intl.DateTimeFormat('es-PE', { dateStyle: 'full' }).format(new Date())}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className={`rounded-3xl border-0 shadow-sm ${card.tone}`}>
              <CardContent className="flex items-start justify-between p-5 sm:p-6">
                <div>
                  <p className="text-base font-bold opacity-80">{card.label}</p>
                  <p className="mt-2 text-4xl sm:text-5xl font-black tracking-tight">{card.value}</p>
                </div>
                <span className="grid size-12 place-items-center rounded-2xl bg-current/10">
                  <Icon className="size-6" />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_0.75fr]">
        <Card className="rounded-3xl border-0 shadow-sm">
          <CardHeader className="flex-row items-center justify-between px-5 pb-3 sm:px-6">
            <div>
              <CardTitle className="text-2xl font-black text-slate-900">Agenda de hoy</CardTitle>
              <p className="mt-1 text-base text-slate-600 font-medium">Las llegadas aparecen automáticamente.</p>
            </div>
            <Badge variant="secondary" className="rounded-full text-sm font-bold px-3 py-1">{data.schedule.length} citas</Badge>
          </CardHeader>
          <CardContent className="px-3 pb-3 sm:px-4">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-base font-black text-slate-900 py-3.5">Hora</TableHead>
                  <TableHead className="text-base font-black text-slate-900 py-3.5">Paciente</TableHead>
                  <TableHead className="text-base font-black text-slate-900 py-3.5">Sesiones</TableHead>
                  <TableHead className="text-base font-black text-slate-900 py-3.5">Estado</TableHead>
                  <TableHead className="text-right text-base font-black text-slate-900 py-3.5">Acción</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.schedule.map((item) => {
                  const status = statusLabels[item.status] ?? statusLabels.scheduled;
                  return (
                    <TableRow key={item.id} className="h-16">
                      <TableCell className="text-base sm:text-lg font-black text-slate-900">{item.time}</TableCell>
                      <TableCell>
                        <button className="text-base sm:text-lg font-bold text-slate-950 hover:text-cyan-800 hover:underline text-left" onClick={() => onPatient({ id: item.patientId, name: item.name, phone: null, used: item.used, total: item.total })}>
                          {item.name}
                        </button>
                      </TableCell>
                      <TableCell className="text-base font-bold text-slate-600">{item.used} de {item.total}</TableCell>
                      <TableCell><Badge className={`rounded-full border-0 text-xs sm:text-sm font-black px-3.5 py-1 ${status.className}`}>{status.label}</Badge></TableCell>
                      <TableCell className="text-right">
                        {item.status === 'checked_in' && (
                          <div className="flex items-center justify-end gap-1.5">
                            <Button size="sm" variant="outline" className="h-9 rounded-xl px-3 text-xs sm:text-sm font-bold" onClick={() => void onStatusChange(item.id, 'in_session')}>Atender</Button>
                            <Button size="sm" className="h-9 rounded-xl px-3 text-xs sm:text-sm font-black bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs" onClick={() => void onStatusChange(item.id, 'completed')}>Completar (+1)</Button>
                          </div>
                        )}
                        {item.status === 'in_session' && (
                          <Button size="sm" className="h-9 rounded-xl px-4 text-xs sm:text-sm font-black bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs" onClick={() => void onStatusChange(item.id, 'completed')}>Completar (+1)</Button>
                        )}
                        {item.status === 'scheduled' && (
                          <div className="flex items-center justify-end gap-1.5">
                            <Button size="sm" variant="outline" className="h-9 rounded-xl px-3 text-xs sm:text-sm font-bold" onClick={() => void onStatusChange(item.id, 'in_session')}>Llegó / Atender</Button>
                            <Button size="sm" className="h-9 rounded-xl px-3 text-xs sm:text-sm font-black bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs" onClick={() => void onStatusChange(item.id, 'completed')}>Completar (+1)</Button>
                          </div>
                        )}
                        {item.status === 'completed' && (
                          <span className="inline-flex items-center text-xs sm:text-sm font-black text-emerald-700">
                            <Check className="mr-1 size-4.5 stroke-[3]" /> Completada
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {(() => {
          const nextItem = data.schedule.find((s) => s.status === 'checked_in' || s.status === 'in_session' || s.status === 'scheduled') ?? data.schedule[0];
          return (
            <Card className="rounded-3xl border-0 bg-primary text-primary-foreground shadow-sm">
              <CardHeader>
                <CardTitle className="text-2xl font-black text-white">Próxima atención</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-5xl sm:text-6xl font-black text-cyan-300">{nextItem?.time ?? '--:--'}</p>
                <p className="text-2xl font-extrabold text-white">{nextItem?.name ?? 'Sin citas registradas'}</p>
                {nextItem && (
                  <Badge className="mt-2 rounded-full bg-cyan-300 text-slate-950 font-black text-sm px-3.5 py-1 hover:bg-cyan-300">
                    {statusLabels[nextItem.status]?.label ?? 'Programada'}
                  </Badge>
                )}
                <div className="mt-6 rounded-2xl bg-white/10 p-5">
                  <div className="flex justify-between text-base font-bold">
                    <span className="text-white/70">Plan de tratamiento</span>
                    <strong className="text-white">{nextItem ? `${nextItem.used} de ${nextItem.total} sesiones` : '-'}</strong>
                  </div>
                  <Progress value={nextItem?.total ? (nextItem.used / nextItem.total) * 100 : 0} className="mt-3 bg-white/15 h-3" />
                </div>
                <Button
                  onClick={() => {
                    if (nextItem) {
                      onPatient({
                        id: nextItem.patientId,
                        name: nextItem.name,
                        phone: null,
                        used: nextItem.used,
                        total: nextItem.total,
                      });
                    }
                  }}
                  disabled={!nextItem}
                  className="mt-4 h-11 w-full rounded-xl bg-white text-primary hover:bg-white/90 font-bold"
                >
                  Abrir ficha <ChevronRight className="ml-1 size-4" />
                </Button>
              </CardContent>
            </Card>
          );
        })()}
      </div>
    </div>
  );
}

function PatientsView({
  patients,
  onPatient,
  onNew,
  onDeleted,
}: {
  patients: Patient[];
  onPatient: (patient: Patient) => void;
  onNew: () => void;
  onDeleted: () => void;
}) {
  const [query, setQuery] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(
    () => patients.filter((patient) => patient.name.toLowerCase().includes(query.toLowerCase())),
    [patients, query],
  );

  async function handleExport() {
    try {
      const res = await fetch('/api/admin/sync');
      if (!res.ok) throw new Error('Error al exportar');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `respaldo_pacientes_quiropraxia_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert('No se pudo descargar la copia de seguridad.');
    }
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSyncing(true);
    setSyncMsg('Sincronizando pacientes con la base de datos...');
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetch('/api/admin/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(json),
      });
      const resData = (await res.json()) as { error?: string; importedCount?: number };
      if (!res.ok) throw new Error(resData.error || 'Error al importar');
      setSyncMsg(`¡Listo! Se sincronizaron ${resData.importedCount || 0} pacientes en la base de datos.`);
      onDeleted();
      setTimeout(() => setSyncMsg(''), 5000);
    } catch (err: unknown) {
      setSyncMsg((err as Error).message || 'Error al procesar el archivo');
      setTimeout(() => setSyncMsg(''), 5000);
    } finally {
      setSyncing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      const response = await fetch('/api/admin/patients', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patientId: id }),
      });
      if (response.ok) {
        onDeleted();
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950">Pacientes</h2>
          <p className="mt-1 text-base text-slate-600 font-medium">Expedientes, sesiones y evolución clínica.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImport}
            accept=".json,application/json"
            className="hidden"
          />
          <Button
            variant="outline"
            onClick={handleExport}
            className="h-12 px-3.5 rounded-xl font-bold text-sm border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs"
            title="Descargar copia de seguridad de todos los pacientes en JSON"
          >
            <Download className="mr-1.5 size-4" /> Exportar (Copia)
          </Button>
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={syncing}
            className="h-12 px-3.5 rounded-xl font-bold text-sm border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs"
            title="Importar pacientes a la base de datos desde un archivo JSON"
          >
            <Upload className="mr-1.5 size-4" /> {syncing ? 'Importando...' : 'Importar a BD'}
          </Button>
          <Button onClick={onNew} className="h-12 px-5 rounded-xl font-bold text-base shadow-sm">
            <Plus className="mr-2 size-5" /> Registrar paciente
          </Button>
        </div>
      </div>
      {syncMsg && (
        <div className="rounded-2xl bg-cyan-50 border border-cyan-200 p-3.5 text-sm font-bold text-cyan-950 flex items-center justify-between">
          <span>{syncMsg}</span>
          <Button variant="ghost" size="sm" onClick={() => setSyncMsg('')} className="h-7 px-2">
            <X className="size-4" />
          </Button>
        </div>
      )}
      <Card className="rounded-3xl border-0 shadow-sm">
        <CardHeader className="pb-3">
          <div className="relative max-w-md">
            <Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar paciente por nombre…" className="h-13 rounded-2xl bg-muted/60 pl-12 text-base font-medium" />
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((patient) => (
            <div
              key={patient.id}
              className="group relative flex flex-col justify-between rounded-2xl border border-border bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  onClick={() => onPatient(patient)}
                  className="flex flex-1 cursor-pointer items-start gap-3.5 min-w-0"
                >
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-cyan-100 text-base font-black text-cyan-900 shadow-xs">
                    {patient.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-lg sm:text-xl font-black text-slate-900 group-hover:text-cyan-800">{patient.name}</span>
                    <span className="mt-1 block text-base font-semibold text-slate-600">{patient.phone || 'Sin teléfono registrado'}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <AlertDialog>
                    <AlertDialogTrigger render={
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={deletingId === patient.id}
                        className="size-9 rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 transition"
                        title="Eliminar paciente"
                      />
                    }>
                      {deletingId === patient.id ? (
                        <LoaderCircle className="size-4.5 animate-spin text-red-600" />
                      ) : (
                        <Trash2 className="size-4.5" />
                      )}
                    </AlertDialogTrigger>
                    <AlertDialogContent className="rounded-3xl">
                      <AlertDialogHeader>
                        <AlertDialogTitle className="text-2xl font-black text-slate-950">¿Eliminar a {patient.name}?</AlertDialogTitle>
                        <AlertDialogDescription className="text-base text-slate-600">
                          Se borrarán su expediente, citas, asistencias, pagos, fotos y ficha de evaluación. Esta acción no se puede deshacer.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="h-11 rounded-xl text-base font-bold">Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => void handleDelete(patient.id)}
                          className="h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white text-base font-bold"
                        >
                          Sí, eliminar
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>

                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => onPatient(patient)}
                    className="size-9 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100"
                    title="Abrir expediente"
                  >
                    <ChevronRight className="size-5" />
                  </Button>
                </div>
              </div>

              <div
                className="mt-5 cursor-pointer"
                onClick={() => onPatient(patient)}
              >
                <div className="flex justify-between text-base font-bold">
                  <span className="text-slate-600">Plan de sesiones</span>
                  <strong className="text-slate-950">{patient.used} / {patient.total}</strong>
                </div>
                <Progress value={patient.total ? (patient.used / patient.total) * 100 : 0} className="mt-2.5 h-2.5" />
              </div>

              <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2 text-sm">
                {patient.attendedToday ? (
                  <span
                    className="inline-flex items-center h-8.5 rounded-xl text-xs font-black bg-emerald-100/90 text-emerald-900 border border-emerald-300 px-3 shadow-2xs"
                    title="El paciente ya tiene su asistencia registrada el día de hoy (máximo 1 al día)"
                  >
                    <Check className="size-3.5 mr-1 stroke-[3]" /> Asistió Hoy (1/día)
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async (e) => {
                      e.stopPropagation();
                      const res = await fetch('/api/admin/appointments', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ patientId: patient.id, action: 'register_session' }),
                      });
                      const body = (await res.json()) as { ok?: boolean; used?: number; total?: number; error?: string };
                      if (res.ok && body.used !== undefined) {
                        patient.used = body.used;
                        patient.attendedToday = true;
                        if (body.total !== undefined) patient.total = body.total;
                        onDeleted(); // triggers refresh()
                      } else if (body.error) {
                        alert(body.error);
                        onDeleted();
                      }
                    }}
                    className="h-8.5 rounded-xl text-xs font-black bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300 shadow-2xs"
                    title="Registrar la asistencia de hoy para este paciente (1 al día)"
                  >
                    <Plus className="size-3 mr-1" /> +1 Asistencia Hoy
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => onPatient(patient)}
                  className="font-black text-cyan-800 hover:text-cyan-950 flex items-center gap-1 text-xs sm:text-sm transition"
                >
                  Ver resumen <ChevronRight className="size-4" />
                </button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="col-span-full py-16 text-center text-muted-foreground">
              <Users className="mx-auto size-14 opacity-30 text-cyan-800" />
              <p className="mt-4 text-xl font-bold text-slate-800">No hay pacientes registrados</p>
              <p className="text-base mt-1">Registra a tu primer paciente para llevar su ficha clínica y control de asistencia.</p>
              <Button onClick={onNew} className="mt-5 h-12 px-6 rounded-xl font-bold text-base">
                <Plus className="mr-2 size-5" /> Registrar paciente
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function CalendarView({ schedule }: { schedule: ScheduleItem[] }) {
  const hours = ['8:00 a. m.', '9:00 a. m.', '10:00 a. m.', '11:00 a. m.', '12:00 p. m.', '1:00 p. m.', '2:00 p. m.', '3:00 p. m.', '4:00 p. m.', '5:00 p. m.'];
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950">Agenda</h2>
        <p className="mt-1 text-base text-slate-600 font-medium">Horario disponible de 8:00 a. m. a 9:00 p. m.</p>
      </div>
      <Card className="overflow-hidden rounded-3xl border-0 shadow-sm">
        <CardHeader className="border-b px-6 py-4">
          <CardTitle className="flex items-center justify-between text-2xl font-black text-slate-950">
            <span>Hoy</span>
            <Badge variant="secondary" className="text-sm font-bold px-3 py-1">{schedule.length} citas</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {hours.map((hour, index) => {
            const item = schedule[index];
            return (
              <div key={hour} className="grid min-h-18 grid-cols-[130px_1fr] border-b last:border-0">
                <div className="border-r px-5 py-4 text-base font-bold text-slate-700 flex items-center">{hour}</div>
                <div className="p-2.5">
                  {item && (
                    <div className="flex h-full items-center justify-between rounded-2xl border-l-4 border-cyan-500 bg-cyan-50/80 px-5 py-3">
                      <div>
                        <p className="text-base sm:text-lg font-black text-cyan-950">{item.name}</p>
                        <p className="text-sm font-semibold text-cyan-800">Sesión quiropráctica · {item.time}</p>
                      </div>
                      <Badge className={`border-0 text-xs sm:text-sm font-black px-3.5 py-1 ${statusLabels[item.status]?.className}`}>
                        {statusLabels[item.status]?.label}
                      </Badge>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

function SupplementsView({ patients, onNew }: { patients: Patient[]; onNew: () => void }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950">Suplementos</h2>
          <p className="mt-1 text-base text-slate-600 font-medium">Productos recomendados y seguimiento por paciente.</p>
        </div>
        <Button onClick={onNew} className="h-12 px-6 rounded-xl font-bold text-base bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm">
          <Plus className="mr-2 size-5" /> Registrar recomendación
        </Button>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        <Card className="rounded-3xl border-0 shadow-sm">
          <CardHeader className="px-6 pt-6 pb-2">
            <CardTitle className="text-2xl font-black text-slate-900">Recomendaciones recientes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5 p-6">
            {[
              ['Luis Vargas', 'Fórmula herbal B-12', '2 cápsulas después del desayuno'],
              ['Ana Torres', 'Complejo de ginseng', '1 cápsula por la mañana'],
              ['Rosa Medina', 'Extracto de cúrcuma', '1 cápsula con alimentos'],
            ].map(([patient, supplement, instruction]) => (
              <div key={patient} className="flex items-center gap-4 rounded-2xl border p-4.5 hover:border-emerald-300 transition bg-white shadow-xs">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-800">
                  <Leaf className="size-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-lg sm:text-xl font-black text-slate-900">{supplement}</p>
                  <p className="mt-1 text-base font-semibold text-slate-600">{patient} · <span className="font-normal text-slate-700">{instruction}</span></p>
                </div>
                {/* Menu del lado derecho con opciones reales y legibles */}
                <DropdownMenu>
                  <DropdownMenuTrigger render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-10 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
                      aria-label={`Opciones para ${supplement}`}
                    >
                      <MoreHorizontal className="size-5" />
                    </Button>
                  } />
                  <DropdownMenuContent align="end" className="w-56 rounded-2xl p-1.5 shadow-xl border bg-white z-50">
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3.5 py-2.5 text-sm font-bold flex items-center gap-2.5 hover:bg-emerald-50 hover:text-emerald-900 text-slate-800"
                      onClick={() => onNew()}
                    >
                      <Plus className="size-4 text-emerald-700" /> Nueva prescripción
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer rounded-xl px-3.5 py-2.5 text-sm font-bold flex items-center gap-2.5 hover:bg-slate-100 text-slate-700"
                      onClick={() => alert(`Detalles del suplemento:\n${supplement}\n\nPaciente: ${patient}\nIndicación: ${instruction}`)}
                    >
                      <FileText className="size-4 text-cyan-700" /> Ver detalle de dosis
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className="rounded-3xl border-0 bg-emerald-950 text-white shadow-sm">
          <CardContent className="p-7">
            <Leaf className="size-10 text-emerald-300" />
            <p className="mt-8 text-base font-bold text-white/80">Pacientes con seguimiento</p>
            <p className="mt-2 text-6xl font-black text-emerald-300">{Math.min(3, patients.length)}</p>
            <p className="mt-6 text-base leading-relaxed text-white/85">
              Registra producto, cantidad, instrucciones, lote y vencimiento sin mezclarlo con los medicamentos declarados por el paciente.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}





type PatientRecord = {
  patientInfo?: {
    id?: string;
    name?: string;
    dni?: string | null;
    address?: string | null;
    occupation?: string | null;
    birthDate?: string | null;
    sex?: string | null;
    phone?: string | null;
  } | null;
  anamnesis?: {
    evaluation_date?: string | null;
    dni?: string | null;
    age?: number | null;
    birth_date?: string | null;
    weight_kg?: number | null;
    height_cm?: number | null;
    address?: string | null;
    occupation?: string | null;
    main_complaint?: string | null;
    pain_duration_hours?: string | null;
    pain_level?: number | null;
    general_health?: string | null;
    sleep_hours?: string | null;
    pregnancy_status?: string | null;
    medications?: string | null;
    alcohol_use?: string | null;
    drug_use?: string | null;
    high_blood_pressure?: string | null;
    thrombosis?: string | null;
    scoliosis?: string | null;
    has_surgeries?: string | null;
    surgery_details?: string | null;
    spine_inclination?: string | null;
    spine_rotation?: string | null;
    spine_extension?: string | null;
    iliac?: string | null;
    gait_tiptoes?: string | null;
    gait_heels?: string | null;
    prone_position?: string | null;
    leg_length?: string | null;
    sacroiliac_pain?: string | null;
    cervical_syndrome?: string | null;
    dynamic_palpation?: string | null;
    stronger_leg?: string | null;
    static_palpation?: string | null;
    muscle_tension?: string | null;
    lumbar_scan?: string | null;
    lumbar_hypomobility?: string | null;
    lumbar_yes_no?: string | null;
    thoracic_scan?: string | null;
    thoracic_hypomobility?: string | null;
    thoracic_listing_level?: string | null;
    cervical_c2_c7_rotation?: string | null;
    cervical_listing_level?: string | null;
    cervical_series?: string | null;
    clinical_notes?: string | null;
  } | null;
  assessment: null | {
    reason?: string; conditions?: string; bodyAnalysis?: string; weightKg?: number;
    heightCm?: number; bmi?: number; healthyWeightMinKg?: number; healthyWeightMaxKg?: number;
    targetWeightKg?: number; dietPlan?: string; notes?: string; assessedAt?: string;
  };
  plan: null | { totalSessions: number; usedSessions: number; sessionsPerWeek: number; startDate?: string; totalAmountCents: number };
  payments: { id: string; amountCents: number; method?: string; paidAt: string }[];
  supplements: { id: string; name: string; instructions?: string; quantity?: string }[];
  visits?: { id: string; appointmentDate: string; startTime: string; status: string; reason?: string | null; createdAt: string; checkedInAt?: string | null }[];
};

function renderSpinePainBadges(val?: string | null) {
  if (!val) return <span className="text-slate-400 font-medium">Normal</span>;
  const parts = val.split(/[•|]/).map((s) => s.trim()).filter(Boolean);
  if (parts.length > 1) {
    return (
      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
        {parts.map((part, idx) => {
          const match = part.match(/([1-5])\/5/);
          const score = match ? Number(match[1]) : 1;
          const badgeClass =
            score >= 4
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : score >= 3
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : score >= 2
              ? 'bg-yellow-50 text-yellow-800 border-yellow-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200';
          return (
            <span
              key={idx}
              className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-bold border ${badgeClass}`}
            >
              {part}
            </span>
          );
        })}
      </div>
    );
  }
  const match = val.match(/([1-5])\/5/);
  if (match) {
    const score = Number(match[1]);
    const badgeClass =
      score >= 4
        ? 'bg-rose-50 text-rose-800 border-rose-200'
        : score >= 3
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : score >= 2
        ? 'bg-yellow-50 text-yellow-800 border-yellow-200'
        : 'bg-emerald-50 text-emerald-800 border-emerald-200';
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-bold border mt-0.5 ${badgeClass}`}>
        {val}
      </span>
    );
  }
  return <strong className="text-slate-900 block mt-0.5">{val}</strong>;
}

function PatientRecordPage({ patient, onBack, onDeleted, onSaved }: { patient: Patient; onBack: () => void; onDeleted: () => void; onSaved: () => void }) {
  const [uploading, setUploading] = useState('');
  const [message, setMessage] = useState('');
  const [qrValue, setQrValue] = useState<string | null>(patient?.qrValue ?? null);
  const [showQr, setShowQr] = useState(false);
  const [qrLoading, setQrLoading] = useState(false);
  const [record, setRecord] = useState<PatientRecord | null>(null);
  const [recordLoading, setRecordLoading] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [updatingSessions, setUpdatingSessions] = useState(false);
  const [showSessionConfig, setShowSessionConfig] = useState(false);
  const [cfgTotal, setCfgTotal] = useState('');
  const [cfgUsed, setCfgUsed] = useState('');

  const loadRecord = useCallback(async () => {
    if (!patient) return;
    await Promise.resolve();
    setRecordLoading(true);
    const response = await fetch(`/api/admin/records?patientId=${encodeURIComponent(patient.id)}`);
    const body = (await response.json()) as PatientRecord & { error?: string };
    setRecordLoading(false);
    if (!response.ok) { setMessage(body.error || 'No se pudo cargar el expediente.'); return; }
    setRecord(body);
    setWeight(body.assessment?.weightKg?.toString() ?? '');
    setHeight(body.assessment?.heightCm?.toString() ?? '');
  }, [patient]);

  // oxlint-disable-next-line react-compiler/react-compiler -- load the selected patient's server record when the dialog opens
  useEffect(() => { void loadRecord(); }, [loadRecord]);

  async function handleQuickSession(action: 'register_session' | 'decrement_session') {
    if (!patient || updatingSessions) return;
    setUpdatingSessions(true);
    try {
      const res = await fetch('/api/admin/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patientId: patient.id, action }),
      });
      const body = (await res.json()) as { ok?: boolean; used?: number; total?: number; error?: string };
      if (res.ok && body.used !== undefined) {
        patient.used = body.used;
        if (body.total !== undefined) patient.total = body.total;
        setMessage(action === 'register_session'
          ? `¡Sesión registrada con éxito! Lleva ${body.used} de ${body.total} sesiones.`
          : `Sesión corregida. Lleva ${body.used} de ${body.total} sesiones.`);
        await loadRecord();
        onSaved();
      } else {
        setMessage(body.error || 'No se pudo actualizar las sesiones.');
      }
    } catch {
      setMessage('Error de conexión al actualizar las sesiones.');
    } finally {
      setUpdatingSessions(false);
    }
  }

  async function handleSaveSessionConfig() {
    if (!patient || updatingSessions) return;
    setUpdatingSessions(true);
    try {
      const res = await fetch('/api/admin/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: patient.id,
          action: 'adjust_sessions',
          totalSessions: Number(cfgTotal) || patient.total,
          usedSessions: Number(cfgUsed) || patient.used,
        }),
      });
      const body = (await res.json()) as { ok?: boolean; used?: number; total?: number; error?: string };
      if (res.ok && body.used !== undefined && body.total !== undefined) {
        patient.used = body.used;
        patient.total = body.total;
        setMessage(`Plan reconfigurado: ${body.used} de ${body.total} sesiones cumplidas.`);
        setShowSessionConfig(false);
        await loadRecord();
        onSaved();
      } else {
        setMessage(body.error || 'No se pudo reconfigurar el plan.');
      }
    } catch {
      setMessage('Error al reconfigurar las sesiones.');
    } finally {
      setUpdatingSessions(false);
    }
  }

  const liveBmi = Number(weight) > 0 && Number(height) > 0
    ? Number(weight) / ((Number(height) / 100) ** 2)
    : null;
  const healthyMin = Number(height) > 0 ? 18.5 * ((Number(height) / 100) ** 2) : null;
  const healthyMax = Number(height) > 0 ? 24.9 * ((Number(height) / 100) ** 2) : null;
  const automaticReferenceWeight = healthyMax && Number(weight) > healthyMax ? healthyMax : null;
  const kilosToTarget = automaticReferenceWeight ? Number(weight) - automaticReferenceWeight : 0;
  const paidCents = record?.payments.reduce((sum, payment) => sum + payment.amountCents, 0) ?? 0;
  const totalCents = record?.plan?.totalAmountCents ?? 0;

  async function upload(file: File | undefined, category: string) {
    if (!file || !patient) return;
    setUploading(category); setMessage('');
    const data = new FormData(); data.set('file', file); data.set('patientId', patient.id); data.set('category', category);
    const response = await fetch('/api/admin/media', { method: 'POST', body: data });
    const body = (await response.json()) as { error?: string; fileName?: string };
    setMessage(response.ok ? `Fotografía ${body.fileName} guardada.` : body.error || 'No se pudo guardar.'); setUploading('');
  }

  async function createQr() {
    if (!patient) return;
    setQrLoading(true);
    setMessage('');
    const response = await fetch('/api/admin/patients', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patientId: patient.id }),
    });
    const body = (await response.json()) as { error?: string; qrValue?: string };
    setQrLoading(false);
    if (!response.ok || !body.qrValue) {
      setMessage(body.error || 'No se pudo crear la tarjeta QR.');
      return;
    }
    setQrValue(body.qrValue);
    setShowQr(true);
  }

  async function saveAssessment(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!patient) return;
    setSavingRecord(true); setMessage('');
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    const response = await fetch('/api/admin/records', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, patientId: patient.id }),
    });
    const body = (await response.json()) as { error?: string };
    setSavingRecord(false);
    if (!response.ok) { setMessage(body.error || 'No se pudo guardar la evaluación.'); return; }
    setMessage('Evaluación, plan y pago guardados correctamente.');
    await loadRecord();
    onSaved();
  }

  async function deletePatient() {
    if (!patient) return;
    setDeleting(true); setMessage('');
    const response = await fetch('/api/admin/patients', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patientId: patient.id }),
    });
    const body = (await response.json()) as { error?: string };
    setDeleting(false);
    if (!response.ok) { setMessage(body.error || 'No se pudo eliminar.'); return; }
    onDeleted();
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const alreadyAttendedToday = record?.visits?.some(
    (v) => v.appointmentDate === todayStr && (v.status === 'completed' || v.status === 'checked_in' || v.status === 'in_session')
  ) ?? (patient.attendedToday ?? false);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 rounded-3xl bg-slate-950 p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div>
          <Button variant="ghost" onClick={onBack} className="-ml-3 mb-3 rounded-xl text-white/75 hover:bg-white/10 hover:text-white"><ArrowLeft /> Volver a pacientes</Button>
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{patient.name}</h2>
          <p className="mt-2 text-white/60">Evaluación, tratamiento, pagos, suplementos y evolución.</p>
        </div>
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-cyan-300 text-xl font-black text-slate-950">{patient.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
      </div>
      <div className="space-y-5 rounded-3xl bg-white p-5 shadow-sm sm:p-7">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl bg-slate-900 text-white p-5 border shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <p className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-300">Control de Sesiones</p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCfgTotal((record?.plan?.totalSessions ?? patient.total).toString());
                      setCfgUsed((record?.plan?.usedSessions ?? patient.used).toString());
                      setShowSessionConfig((prev) => !prev);
                    }}
                    className="h-7 text-xs font-bold text-cyan-300 hover:text-white hover:bg-white/10 px-2 rounded-lg"
                  >
                    <Settings2 className="size-3.5 mr-1" /> Reconfigurar
                  </Button>
                </div>
                <p className="mt-2 text-3xl font-black text-white">
                  {patient.used} <span className="text-lg font-normal text-slate-400">/ {patient.total}</span>
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {alreadyAttendedToday ? (
                    <span
                      className="inline-flex items-center h-8 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs font-black px-2.5"
                      title="El paciente ya tiene una asistencia registrada el día de hoy (1 asistencia por día)"
                    >
                      <Check className="size-3.5 mr-1 stroke-[3]" /> Asistió Hoy (1/día)
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      disabled={updatingSessions}
                      onClick={() => void handleQuickSession('register_session')}
                      className="h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs"
                    >
                      <Plus className="size-3.5 mr-1" /> +1 Sesión Hoy
                    </Button>
                  )}
                  {patient.used > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={updatingSessions}
                      onClick={() => void handleQuickSession('decrement_session')}
                      className="h-8 rounded-lg border-white/20 bg-white/10 text-white hover:bg-white/20 text-xs font-bold"
                      title="Disminuir 1 si hubo un error"
                    >
                      <Minus className="size-3.5 mr-1" /> -1 Corregir
                    </Button>
                  )}
                </div>
              </div>
              <div className="rounded-2xl bg-cyan-50 p-5 border border-cyan-100 flex flex-col justify-between">
                <div>
                  <p className="text-sm font-bold uppercase tracking-wider text-cyan-900">Teléfono</p>
                  <p className="mt-2 text-xl font-black text-cyan-950">{patient.phone || 'Sin registrar'}</p>
                </div>
                <div className="mt-2">
                  <span className="text-xs text-cyan-800 font-bold">
                    {Math.max(0, patient.total - patient.used)} sesiones restantes
                  </span>
                </div>
              </div>
              <div className="rounded-2xl bg-emerald-50 p-5 border border-emerald-100 flex flex-col justify-between">
                <div>
                  <p className="text-sm font-bold uppercase tracking-wider text-emerald-900">Estado del Plan</p>
                  <p className="mt-2 text-xl font-black text-emerald-950">
                    {patient.used >= patient.total ? '🎉 Plan Completado' : '⚡ Plan Activo'}
                  </p>
                </div>
                <div className="mt-2">
                  <span className="text-xs text-emerald-800 font-bold">
                    {record?.plan?.sessionsPerWeek ? `${record.plan.sessionsPerWeek} sesiones por semana` : 'Frecuencia flexible'}
                  </span>
                </div>
              </div>
            </div>

            {showSessionConfig && (
              <div className="rounded-2xl border-2 border-cyan-500 bg-cyan-50/60 p-4 sm:p-5 space-y-3.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-sm sm:text-base text-cyan-950 flex items-center gap-2">
                    <Settings2 className="size-4.5 text-cyan-700" /> Reconfigurar Sesiones del Paciente
                  </h4>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowSessionConfig(false)}
                    className="size-7 p-0 text-slate-500 hover:text-slate-900 rounded-lg"
                  >
                    ✕
                  </Button>
                </div>
                <p className="text-xs text-slate-600">
                  Modifica el total del paquete (ej. 10, 12) o las sesiones ya cumplidas. Útil cuando el paciente asiste sin cita previa o cumple varias sesiones en una misma semana.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs font-bold text-slate-700">Total de sesiones del paquete</Label>
                    <Input
                      type="number"
                      min="1"
                      max="99"
                      value={cfgTotal}
                      onChange={(e) => setCfgTotal(e.target.value)}
                      className="h-10 bg-white rounded-xl font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-bold text-slate-700">Sesiones cumplidas / asistidas</Label>
                    <Input
                      type="number"
                      min="0"
                      max="99"
                      value={cfgUsed}
                      onChange={(e) => setCfgUsed(e.target.value)}
                      className="h-10 bg-white rounded-xl font-bold text-emerald-700"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowSessionConfig(false)}
                    className="h-9 rounded-xl text-xs font-bold"
                  >
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    disabled={updatingSessions}
                    onClick={() => void handleSaveSessionConfig()}
                    className="h-9 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-black"
                  >
                    {updatingSessions ? <LoaderCircle className="size-3.5 animate-spin mr-1" /> : <CheckCircle2 className="size-3.5 mr-1" />}
                    Guardar Configuración
                  </Button>
                </div>
              </div>
            )}
            {record?.patientInfo && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 rounded-2xl border bg-slate-50/70 p-5">
                <div>
                  <span className="text-sm text-slate-700 font-extrabold uppercase block">DNI</span>
                  <p className="text-base sm:text-lg font-black text-slate-900 mt-0.5">{record.patientInfo.dni || 'No registrado'}</p>
                </div>
                <div>
                  <span className="text-sm text-slate-700 font-extrabold uppercase block">Dirección</span>
                  <p className="text-base font-bold text-slate-900 mt-0.5">{record.patientInfo.address || 'No registrada'}</p>
                </div>
                <div>
                  <span className="text-sm text-slate-700 font-extrabold uppercase block">Profesión</span>
                  <p className="text-base font-bold text-slate-900 mt-0.5">{record.patientInfo.occupation || 'No registrada'}</p>
                </div>
                <div>
                  <span className="text-sm text-slate-700 font-extrabold uppercase block">F. Nacimiento</span>
                  <p className="text-base font-bold text-slate-900 mt-0.5">{record.patientInfo.birthDate || 'No registrada'}</p>
                </div>
              </div>
            )}
            {record?.anamnesis && (
              <div className="space-y-5 rounded-3xl border border-cyan-200 bg-cyan-50/30 p-6">
                <div className="flex items-center gap-3.5">
                  <span className="grid size-12 place-items-center rounded-2xl bg-cyan-700 text-white shadow-sm">
                    <Activity className="size-6" />
                  </span>
                  <div>
                    <h3 className="text-lg sm:text-xl font-black text-slate-900">Ficha de Anamnesis y Evaluación Quiropráctica</h3>
                    <p className="text-sm text-slate-600 font-medium">Registrada el {record.anamnesis.evaluation_date || 'primer día'}</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-5 shadow-sm border space-y-3">
                  <p className="text-sm font-black uppercase tracking-wider text-cyan-800">1. Anamnesis y Estado de Salud</p>
                  <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Queja Principal</span>
                      <strong className="text-base font-black text-slate-900 block mt-0.5">{record.anamnesis.main_complaint || 'No indicada'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Duración del Dolor</span>
                      <strong className="text-base font-black text-slate-900 block mt-0.5">{record.anamnesis.pain_duration_hours ? `${record.anamnesis.pain_duration_hours} hrs` : 'No indicada'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Escala de Dolor (1 a 10)</span>
                      <Badge className={cn('mt-1 text-sm font-black px-3 py-1', (record.anamnesis.pain_level ?? 0) >= 7 ? 'bg-red-500' : (record.anamnesis.pain_level ?? 0) >= 4 ? 'bg-amber-500' : 'bg-emerald-600')}>
                        {record.anamnesis.pain_level ?? '-'}/10
                      </Badge>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Estado de Salud General</span>
                      <strong className="text-base font-black text-slate-900 block mt-0.5">{record.anamnesis.general_health || 'No indicado'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Horas de Sueño</span>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <strong className="text-base font-black text-slate-900">
                          {record.anamnesis.sleep_hours
                            ? record.anamnesis.sleep_hours.toLowerCase().includes('hora') || record.anamnesis.sleep_hours.toLowerCase().includes('hr')
                              ? record.anamnesis.sleep_hours
                              : `${record.anamnesis.sleep_hours} hrs`
                            : 'No indicado'}
                        </strong>
                        {(() => {
                          const parsed = parseFloat((record.anamnesis.sleep_hours || '').replace(',', '.').match(/\d+(\.\d+)?/)?.[0] ?? '');
                          if (isNaN(parsed) || parsed <= 0) return null;
                          if (parsed < 6) {
                            return (
                              <Badge className="bg-rose-500 hover:bg-rose-600 text-xs font-black px-2 py-0.5">
                                🚨 Déficit severo ({parsed}h)
                              </Badge>
                            );
                          }
                          if (parsed < 7) {
                            return (
                              <Badge className="bg-amber-500 hover:bg-amber-600 text-xs font-black px-2 py-0.5">
                                ⚠️ Insuficiente ({parsed}h)
                              </Badge>
                            );
                          }
                          if (parsed <= 9) {
                            return (
                              <Badge className="bg-emerald-600 hover:bg-emerald-700 text-xs font-black px-2 py-0.5">
                                ✓ Óptimo ({parsed}h)
                              </Badge>
                            );
                          }
                          return (
                            <Badge className="bg-sky-600 hover:bg-sky-700 text-xs font-black px-2 py-0.5">
                              Prolongado ({parsed}h)
                            </Badge>
                          );
                        })()}
                      </div>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Embarazo</span>
                      <strong className="text-base font-black text-slate-900 block mt-0.5">{record.anamnesis.pregnancy_status || 'No'}</strong>
                    </div>
                    <div className="sm:col-span-2 md:col-span-3">
                      <span className="text-sm text-slate-700 font-bold block">Medicamento que toma</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.medications || 'Ninguno reportado'}</strong>
                    </div>
                    {[
                      { label: 'Toma alcohol', value: record.anamnesis.alcohol_use },
                      { label: 'Consume drogas', value: record.anamnesis.drug_use },
                      { label: 'Presión arterial', value: record.anamnesis.high_blood_pressure },
                      { label: 'Trombosis', value: record.anamnesis.thrombosis },
                      { label: 'Escoliosis', value: record.anamnesis.scoliosis },
                    ].map((item) => (
                      <div key={item.label}>
                        <span className="text-sm text-slate-700 font-bold block">{item.label}</span>
                        <Badge className={cn('mt-1 text-sm font-black px-3 py-0.5', item.value === 'Sí' ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-800')}>
                          {item.value || 'No indicado'}
                        </Badge>
                      </div>
                    ))}
                    <div className="sm:col-span-2 md:col-span-3">
                      <span className="text-sm text-slate-700 font-bold block">Operaciones</span>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Badge className={cn('text-sm font-black px-3 py-0.5', record.anamnesis.has_surgeries === 'Sí' ? 'bg-rose-500 text-white' : 'bg-slate-200 text-slate-800')}>
                          {record.anamnesis.has_surgeries || 'No indicado'}
                        </Badge>
                        {record.anamnesis.has_surgeries === 'Sí' && (
                          <strong className="text-base font-bold text-slate-900">
                            {record.anamnesis.surgery_details || 'Sin detalles registrados'}
                          </strong>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-5 shadow-sm border space-y-3">
                  <p className="text-sm font-black uppercase tracking-wider text-cyan-800">Evaluación de la Columna Vertebral</p>
                  <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Inclinación</span>
                      {renderSpinePainBadges(record.anamnesis.spine_inclination)}
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Rotación</span>
                      {renderSpinePainBadges(record.anamnesis.spine_rotation)}
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Extensión</span>
                      {renderSpinePainBadges(record.anamnesis.spine_extension)}
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Ilíaco</span>
                      {renderSpinePainBadges(record.anamnesis.iliac)}
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Marcha de Puntas</span>
                      <strong className="text-base font-black text-slate-900 block mt-0.5">{record.anamnesis.gait_tiptoes || 'Normal'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Marcha de Talones</span>
                      <strong className="text-base font-black text-slate-900 block mt-0.5">{record.anamnesis.gait_heels || 'Normal'}</strong>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-5 shadow-sm border space-y-3">
                  <p className="text-sm font-black uppercase tracking-wider text-cyan-800">2. Evaluación Postural y Palpación</p>
                  <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Posición Prono: Largo de Piernas</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.leg_length || record.anamnesis.prone_position || 'Iguales'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Dolor Sacro Ilíaco</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.sacroiliac_pain || 'No'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Síndrome Cervical</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.cervical_syndrome || 'No'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Palpación Dinámica</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.dynamic_palpation || 'Normal'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Pierna más resistente</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.stronger_leg || 'Simétrica'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Palpación Estática</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.static_palpation || 'Normal'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Tensión muscular / Sensibilidad</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.muscle_tension || 'Sin hallazgos'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Escaneo Lumbar</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.lumbar_hypomobility || record.anamnesis.lumbar_scan || 'Sin hallazgos'}</strong>
                    </div>
                    <div className="sm:col-span-2 md:col-span-3">
                      <span className="text-sm text-slate-700 font-bold block">Escaneo Torácico</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.thoracic_scan || record.anamnesis.thoracic_hypomobility || 'Sin hallazgos'}</strong>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-5 shadow-sm border space-y-3">
                  <p className="text-sm font-black uppercase tracking-wider text-cyan-800">3. Evaluación Cervical y Hallazgos</p>
                  <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Cervical (C2 / C7 Rotación)</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.cervical_c2_c7_rotation || 'Normal'}</strong>
                    </div>
                    <div>
                      <span className="text-sm text-slate-700 font-bold block">Nivel Listado (Serie 1 al 7)</span>
                      <strong className="text-base font-bold text-slate-900 block mt-0.5">{record.anamnesis.cervical_series || record.anamnesis.cervical_listing_level || 'Normal'}</strong>
                    </div>
                    {record.anamnesis.clinical_notes && (
                      <div className="sm:col-span-2 md:col-span-3">
                        <span className="text-sm text-slate-700 font-bold block">Notas Clínicas Adicionales</span>
                        <p className="text-base text-slate-900 font-medium mt-0.5 leading-relaxed">{record.anamnesis.clinical_notes}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
            {/* Historial de Asistencias y Sesiones Realizadas */}
            <div className="rounded-3xl border bg-slate-50/50 p-5 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-9 place-items-center rounded-xl bg-cyan-700 text-white shadow-xs">
                    <CalendarDays className="size-4.5" />
                  </span>
                  <div>
                    <h3 className="font-extrabold text-base text-slate-900">Historial de Asistencias y Sesiones Realizadas</h3>
                    <p className="text-xs text-muted-foreground">
                      Control detallado de cada día que el paciente asistió a la clínica ({record?.visits?.length ?? 0} registros).
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  disabled={updatingSessions || alreadyAttendedToday}
                  onClick={() => void handleQuickSession('register_session')}
                  className={cn(
                    "h-9 rounded-xl font-bold text-xs shadow-xs self-start sm:self-auto",
                    alreadyAttendedToday
                      ? "bg-slate-200 text-slate-500 cursor-not-allowed border"
                      : "bg-emerald-700 hover:bg-emerald-800 text-white"
                  )}
                  title={alreadyAttendedToday ? "El paciente ya asistió el día de hoy (máximo 1 asistencia por día)" : undefined}
                >
                  {alreadyAttendedToday ? (
                    <>
                      <Check className="size-3.5 mr-1 stroke-[3]" /> Ya asistió hoy (1/día)
                    </>
                  ) : (
                    <>
                      <Plus className="size-3.5 mr-1" /> +1 Registrar Sesión Hoy
                    </>
                  )}
                </Button>
              </div>

              {record?.visits && record.visits.length > 0 ? (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {record.visits.map((v, idx) => (
                    <div key={v.id || idx} className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-1 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-cyan-950">
                          Visita #{record.visits!.length - idx}
                        </span>
                        <span className={cn(
                          'text-[10px] font-black px-2 py-0.5 rounded-full uppercase',
                          v.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : v.status === 'checked_in'
                            ? 'bg-cyan-100 text-cyan-800'
                            : 'bg-slate-100 text-slate-700'
                        )}>
                          {v.status === 'completed' ? 'Completada' : v.status === 'checked_in' ? 'Checked in' : v.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-700 font-semibold flex items-center gap-2 pt-0.5">
                        <span>📅 {v.appointmentDate}</span>
                        <span>⏰ {v.startTime}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {v.reason || 'Sesión presencial asistida'}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-muted-foreground bg-white">
                  Aún no hay asistencias registradas para este paciente. Presiona <strong>"+1 Registrar Sesión Hoy"</strong> o escanea el QR cuando acuda a la clínica.
                </div>
              )}
            </div>

            <div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Progreso del plan</span><strong>{Math.max(0, patient.total - patient.used)} restantes</strong></div>
              <Progress value={patient.total ? (patient.used / patient.total) * 100 : 0} className="mt-2" />
            </div>
            {recordLoading ? (
              <div className="flex items-center gap-2 rounded-2xl bg-muted p-4 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Cargando expediente…</div>
            ) : (
              <form key={record?.assessment?.assessedAt ?? 'new'} onSubmit={saveAssessment} className="space-y-5 rounded-3xl border bg-white p-5">
                <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-cyan-100 text-cyan-900"><Scale className="size-5" /></span><div><h3 className="font-extrabold">Evaluación y plan</h3><p className="text-sm text-muted-foreground">Registra lo observado y lo declarado por el paciente.</p></div></div>
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2"><Label htmlFor="weightKg">Peso actual (kg)</Label><Input id="weightKg" name="weightKg" type="number" min="1" max="400" step="0.1" value={weight} onChange={(event) => setWeight(event.target.value)} className="h-11 rounded-xl" /></div>
                  <div className="space-y-2"><Label htmlFor="heightCm">Talla (cm)</Label><Input id="heightCm" name="heightCm" type="number" min="50" max="250" step="0.1" value={height} onChange={(event) => setHeight(event.target.value)} className="h-11 rounded-xl" /></div>
                  <div className="space-y-2"><Label htmlFor="targetWeightKg">Peso de referencia automático (kg)</Label><Input id="targetWeightKg" name="targetWeightKg" type="number" readOnly value={automaticReferenceWeight?.toFixed(1) ?? ''} placeholder="No corresponde bajar" className="h-11 rounded-xl bg-muted/60 font-bold" /></div>
                </div>
                {liveBmi && healthyMin && healthyMax && (
                  <div className="grid gap-3 rounded-2xl bg-slate-950 p-4 text-white sm:grid-cols-3">
                    <div><p className="text-xs text-white/60">IMC orientativo</p><p className="mt-1 text-2xl font-black">{liveBmi.toFixed(1)}</p></div>
                    <div><p className="text-xs text-white/60">Rango de referencia por IMC</p><p className="mt-1 font-bold">{healthyMin.toFixed(1)}–{healthyMax.toFixed(1)} kg</p></div>
                    <div><p className="text-xs text-white/60">Kilos sobre el rango</p><p className="mt-1 font-bold">{kilosToTarget > 0 ? `${kilosToTarget.toFixed(1)} kg` : 'No corresponde bajar'}</p></div>
                  </div>
                )}
                <p className="text-xs leading-5 text-muted-foreground">Cálculo automático para adultos: 24.9 × talla². El IMC es solo una referencia de tamizaje; no se aplica igual a menores de 20 años, embarazo ni todos los tipos de composición corporal. La meta final debe confirmarla un profesional de salud.</p>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2"><Label htmlFor="reason">Motivo de consulta</Label><Textarea id="reason" name="reason" defaultValue={record?.assessment?.reason} placeholder="Dolor, molestia, tiempo de evolución…" className="min-h-24 rounded-xl" /></div>
                  <div className="space-y-2"><Label htmlFor="conditions">Enfermedades y antecedentes declarados</Label><Textarea id="conditions" name="conditions" defaultValue={record?.assessment?.conditions} placeholder="Diagnósticos, operaciones, alergias, medicamentos…" className="min-h-24 rounded-xl" /></div>
                  <div className="space-y-2"><Label htmlFor="bodyAnalysis">Análisis corporal</Label><Textarea id="bodyAnalysis" name="bodyAnalysis" defaultValue={record?.assessment?.bodyAnalysis} placeholder="Postura, movilidad, zonas observadas…" className="min-h-24 rounded-xl" /></div>
                  <div className="space-y-2"><Label htmlFor="dietPlan">Dieta o recomendaciones</Label><Textarea id="dietPlan" name="dietPlan" defaultValue={record?.assessment?.dietPlan} placeholder="Indicaciones acordadas y seguimiento…" className="min-h-24 rounded-xl" /></div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="space-y-2"><Label htmlFor="totalSessions">Sesiones del plan</Label><Input id="totalSessions" name="totalSessions" type="number" min="1" max="99" defaultValue={record?.plan?.totalSessions ?? patient.total} className="h-11 rounded-xl" /></div>
                  <div className="space-y-2"><Label htmlFor="usedSessions">Sesiones cumplidas</Label><Input id="usedSessions" name="usedSessions" type="number" min="0" max="99" defaultValue={record?.plan?.usedSessions ?? patient.used} className="h-11 rounded-xl font-bold text-emerald-700" /></div>
                  <div className="space-y-2"><Label htmlFor="sessionsPerWeek">Veces por semana</Label><Input id="sessionsPerWeek" name="sessionsPerWeek" type="number" min="1" max="7" defaultValue={record?.plan?.sessionsPerWeek ?? 3} className="h-11 rounded-xl" /></div>
                  <div className="space-y-2"><Label htmlFor="startDate">Inicio del plan</Label><Input id="startDate" name="startDate" type="date" defaultValue={record?.plan?.startDate ?? new Date().toISOString().slice(0, 10)} className="h-11 rounded-xl" /></div>
                  <div className="space-y-2"><Label htmlFor="totalAmount">Monto total (S/)</Label><Input id="totalAmount" name="totalAmount" type="number" min="0" step="0.01" defaultValue={totalCents ? (totalCents / 100).toFixed(2) : ''} className="h-11 rounded-xl" /></div>
                </div>
                <div className="grid gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <div className="space-y-2"><Label htmlFor="paymentAmount">Nuevo abono (S/)</Label><Input id="paymentAmount" name="paymentAmount" type="number" min="0" step="0.01" placeholder="0.00" className="h-11 rounded-xl bg-white" /></div>
                  <div className="space-y-2"><Label htmlFor="paymentMethod">Forma de pago</Label><Select name="paymentMethod"><SelectTrigger id="paymentMethod" className="h-11 w-full rounded-xl bg-white"><SelectValue placeholder="Seleccionar" /></SelectTrigger><SelectContent><SelectItem value="cash">Efectivo</SelectItem><SelectItem value="yape">Yape</SelectItem><SelectItem value="plin">Plin</SelectItem><SelectItem value="transfer">Transferencia</SelectItem><SelectItem value="card">Tarjeta</SelectItem></SelectContent></Select></div>
                  <div className="min-w-36 rounded-xl bg-white px-4 py-2.5"><p className="text-xs text-muted-foreground">Pagado / saldo</p><p className="font-black">S/ {(paidCents / 100).toFixed(2)} · S/ {(Math.max(0, totalCents - paidCents) / 100).toFixed(2)}</p></div>
                </div>
                <div className="space-y-2"><Label htmlFor="notes">Notas adicionales</Label><Textarea id="notes" name="notes" defaultValue={record?.assessment?.notes} className="min-h-20 rounded-xl" /></div>
                <Button type="submit" disabled={savingRecord} className="h-12 w-full rounded-xl font-bold">{savingRecord ? <LoaderCircle className="animate-spin" /> : <CheckCircle2 />} Guardar evaluación y plan</Button>
              </form>
            )}
            {record && (record.payments.length > 0 || record.supplements.length > 0) && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border p-4"><h3 className="flex items-center gap-2 font-extrabold"><WalletCards className="size-5 text-emerald-700" /> Historial de pagos</h3><div className="mt-3 space-y-2">{record.payments.map((payment) => <div key={payment.id} className="flex justify-between rounded-xl bg-muted px-3 py-2 text-sm"><span>{payment.method || 'Pago'} · {new Date(payment.paidAt).toLocaleDateString('es-PE')}</span><strong>S/ {(payment.amountCents / 100).toFixed(2)}</strong></div>)}</div></div>
                <div className="rounded-2xl border p-4"><h3 className="flex items-center gap-2 font-extrabold"><Leaf className="size-5 text-emerald-700" /> Suplementos indicados</h3><div className="mt-3 space-y-2">{record.supplements.map((item) => <div key={item.id} className="rounded-xl bg-muted px-3 py-2 text-sm"><strong>{item.name}</strong><p className="text-muted-foreground">{item.instructions || 'Sin indicaciones registradas'}</p></div>)}</div></div>
              </div>
            )}
            <div className="rounded-2xl border border-cyan-200 bg-cyan-50/60 p-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div><h3 className="font-extrabold">Tarjeta personal QR</h3><p className="mt-1 text-sm text-muted-foreground">El paciente la presenta en cada visita.</p></div>
                {qrValue ? (
                  <Button onClick={() => setShowQr((current) => !current)} className="rounded-xl"><QrCode /> {showQr ? 'Ocultar tarjeta' : 'Ver y compartir'}</Button>
                ) : (
                  <Button onClick={() => void createQr()} disabled={qrLoading} className="rounded-xl">{qrLoading ? <LoaderCircle className="animate-spin" /> : <QrCode />} Crear tarjeta</Button>
                )}
              </div>
              {showQr && qrValue && <PatientQrCard name={patient.name} qrValue={qrValue} phone={patient.phone} />}
            </div>
            <div>
              <h3 className="font-extrabold">Fotografías de evolución</h3>
              <p className="mt-1 text-sm text-muted-foreground">Archivos privados ligados al expediente.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {(['before', 'after'] as const).map((category) => (
                  <label key={category} className="flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-cyan-300 bg-cyan-50/50 p-4 text-center transition hover:bg-cyan-50">
                    <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => void upload(event.target.files?.[0], category)} />
                    <ImagePlus className="size-6 text-cyan-800" />
                    <span className="mt-2 text-sm font-bold">Foto {category === 'before' ? 'antes' : 'después'}</span>
                    <span className="mt-1 text-xs text-muted-foreground">{uploading === category ? 'Guardando…' : 'Tomar o seleccionar'}</span>
                  </label>
                ))}
              </div>
            </div>
            {message && <p className="rounded-xl bg-muted p-3 text-sm font-medium">{message}</p>}
            <div className="flex flex-wrap justify-between gap-2">
              <Button variant="outline" className="rounded-xl" onClick={() => document.getElementById('reason')?.focus()}><FileText /> Ir a evaluación</Button>
              <AlertDialog>
                <AlertDialogTrigger render={<Button variant="outline" className="rounded-xl border-red-200 text-red-700 hover:bg-red-50" />}><Trash2 /> Eliminar paciente</AlertDialogTrigger>
                <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>¿Eliminar a {patient.name}?</AlertDialogTitle><AlertDialogDescription>Se borrarán su expediente, citas, asistencias, pagos, fotos registradas y suplementos. Esta acción no se puede deshacer.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => void deletePatient()} disabled={deleting} className="bg-red-700 hover:bg-red-800">{deleting ? 'Eliminando…' : 'Sí, eliminar'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
              </AlertDialog>
            </div>
      </div>
    </div>
  );
}

function SupplementDialog({ patients, open, onOpenChange }: { patients: Patient[]; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [saving, setSaving] = useState(false); const [message, setMessage] = useState('');
  async function submit(event: React.SyntheticEvent<HTMLFormElement>) { event.preventDefault(); setSaving(true); setMessage(''); const payload = Object.fromEntries(new FormData(event.currentTarget).entries()); const response = await fetch('/api/admin/supplements', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); const body = (await response.json()) as { error?: string }; setSaving(false); if (response.ok) setMessage('Suplemento registrado correctamente.'); else setMessage(body.error || 'No se pudo guardar.'); }
  return (
    <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) setMessage(''); }}><DialogContent className="max-w-lg rounded-[1.75rem] p-6 sm:p-7"><DialogHeader><DialogTitle className="text-xl font-extrabold">Registrar suplemento</DialogTitle><DialogDescription>Guarda la recomendación separada de los medicamentos declarados.</DialogDescription></DialogHeader><form onSubmit={submit} className="mt-2 grid gap-4"><div className="space-y-2"><Label htmlFor="supplement-patient">Paciente</Label><Select name="patientId" required><SelectTrigger id="supplement-patient" className="h-11 w-full rounded-xl"><SelectValue placeholder="Seleccionar paciente" /></SelectTrigger><SelectContent>{patients.map((patient) => <SelectItem key={patient.id} value={patient.id}>{patient.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label htmlFor="supplement-name">Nombre del suplemento</Label><Input id="supplement-name" name="name" required className="h-11 rounded-xl" /></div><div className="space-y-2"><Label htmlFor="instructions">Indicaciones de uso</Label><Input id="instructions" name="instructions" placeholder="Ej. 1 cápsula después del desayuno" className="h-11 rounded-xl" /></div><div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label htmlFor="quantity">Cantidad</Label><Input id="quantity" name="quantity" className="h-11 rounded-xl" /></div><div className="space-y-2"><Label htmlFor="lotNumber">Lote</Label><Input id="lotNumber" name="lotNumber" className="h-11 rounded-xl" /></div></div>{message && <p className="rounded-xl bg-muted p-3 text-sm font-medium">{message}</p>}<Button type="submit" disabled={saving} className="h-12 rounded-xl font-bold">{saving ? <LoaderCircle className="animate-spin" /> : <Leaf />} Guardar recomendación</Button></form></DialogContent></Dialog>
  );
}
