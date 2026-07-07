import { useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { Plus, MessageSquare, Eye, EyeOff, Calendar, Bell, CheckCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import TechAvatar from '@/components/TechAvatar';

export default function FeedbacksPage() {
  const { user, hasRole } = useAuth();
  const { state, getTechnicianNames, addFeedback, scheduleFeedback, markFeedbackNotified, markFeedbackCompleted } = useData();
  const [showForm, setShowForm] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [activeTab, setActiveTab] = useState<'feedbacks' | 'agendados'>('feedbacks');
  const [form, setForm] = useState({ technicianId: '', theme: '', perception: '', nextStep: '', visibility: 'publico' as 'publico' | 'privado' });
  const [scheduleForm, setScheduleForm] = useState({ technicianId: '', scheduledDate: '', topic: '' });

  const technicians = getTechnicianNames();

  const visibleFeedbacks = user?.role === 'tecnico'
    ? state.feedbacks.filter(f => f.visibility === 'publico')
    : state.feedbacks;

  const handleSubmitFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    const tech = technicians.find(t => t.id === form.technicianId);
    addFeedback({
      technicianId: form.technicianId,
      technicianName: tech?.name || '',
      date: new Date().toISOString().split('T')[0],
      theme: form.theme,
      perception: form.perception,
      nextStep: form.nextStep,
      visibility: form.visibility,
      createdBy: user?.name || '',
    });
    setForm({ technicianId: '', theme: '', perception: '', nextStep: '', visibility: 'publico' });
    setShowForm(false);
  };

  const handleSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const tech = technicians.find(t => t.id === scheduleForm.technicianId);
    scheduleFeedback({
      technicianId: scheduleForm.technicianId,
      technicianName: tech?.name || '',
      scheduledDate: scheduleForm.scheduledDate,
      topic: scheduleForm.topic,
      notified: false,
      completed: false,
    });
    setScheduleForm({ technicianId: '', scheduledDate: '', topic: '' });
    setShowSchedule(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Feedbacks</h1>
          <p className="text-sm text-muted-foreground">{visibleFeedbacks.length} registros · {state.scheduledFeedbacks.filter(s => !s.completed).length} agendados</p>
        </div>
        {hasRole(['admin', 'gerente']) && (
          <div className="flex gap-2">
            <button onClick={() => { setShowSchedule(!showSchedule); setShowForm(false); }}
              className="flex items-center gap-2 rounded-lg bg-warning/10 border border-warning/20 px-4 py-2 text-sm font-medium text-warning hover:bg-warning/20 transition-colors">
              <Calendar className="h-4 w-4" /> Agendar
            </button>
            <button onClick={() => { setShowForm(!showForm); setShowSchedule(false); }}
              className="flex items-center gap-2 rounded-lg gradient-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity">
              <Plus className="h-4 w-4" /> Novo Feedback
            </button>
          </div>
        )}
      </div>

      {/* Schedule Form */}
      {showSchedule && (
        <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} onSubmit={handleSchedule}
          className="rounded-xl border border-warning/20 bg-card p-5 space-y-4">
          <h2 className="font-display text-lg font-semibold text-card-foreground flex items-center gap-2">
            <Calendar className="h-5 w-5 text-warning" /> Agendar Feedback
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Técnico</label>
              <select value={scheduleForm.technicianId} onChange={e => setScheduleForm({ ...scheduleForm, technicianId: e.target.value })} required
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="">Selecione...</option>
                {technicians.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Data</label>
              <input type="date" value={scheduleForm.scheduledDate} onChange={e => setScheduleForm({ ...scheduleForm, scheduledDate: e.target.value })} required
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Tema</label>
              <input value={scheduleForm.topic} onChange={e => setScheduleForm({ ...scheduleForm, topic: e.target.value })} required
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring" placeholder="Assunto do feedback" />
            </div>
          </div>
          <div className="flex gap-3">
            <button type="submit" className="rounded-lg bg-warning px-6 py-2 text-sm font-medium text-warning-foreground hover:opacity-90 transition-opacity">Agendar</button>
            <button type="button" onClick={() => setShowSchedule(false)} className="rounded-lg bg-muted px-6 py-2 text-sm font-medium text-muted-foreground">Cancelar</button>
          </div>
        </motion.form>
      )}

      {/* New Feedback Form */}
      {showForm && (
        <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} onSubmit={handleSubmitFeedback}
          className="rounded-xl border bg-card p-5 space-y-4">
          <h2 className="font-display text-lg font-semibold text-card-foreground">Registrar Feedback</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Técnico</label>
              <select value={form.technicianId} onChange={e => setForm({ ...form, technicianId: e.target.value })} required
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="">Selecione...</option>
                {technicians.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Tema</label>
              <input value={form.theme} onChange={e => setForm({ ...form, theme: e.target.value })} required
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Percepção</label>
            <textarea value={form.perception} onChange={e => setForm({ ...form, perception: e.target.value })} required rows={3}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Próximo Passo</label>
            <input value={form.nextStep} onChange={e => setForm({ ...form, nextStep: e.target.value })} required
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
          </div>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="vis" checked={form.visibility === 'publico'} onChange={() => setForm({ ...form, visibility: 'publico' })} className="accent-primary" />
              <span className="text-sm text-card-foreground">Público</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="vis" checked={form.visibility === 'privado'} onChange={() => setForm({ ...form, visibility: 'privado' })} className="accent-primary" />
              <span className="text-sm text-card-foreground">Privado</span>
            </label>
          </div>
          <div className="flex gap-3">
            <button type="submit" className="rounded-lg gradient-primary px-6 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity">Salvar</button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg bg-muted px-6 py-2 text-sm font-medium text-muted-foreground">Cancelar</button>
          </div>
        </motion.form>
      )}

      {/* Tabs */}
      <div className="flex gap-1">
        {[{ key: 'feedbacks' as const, label: 'Feedbacks' }, { key: 'agendados' as const, label: 'Agendados' }].map(tab => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${activeTab === tab.key ? 'gradient-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'feedbacks' ? (
        <div className="space-y-3">
          {visibleFeedbacks.length === 0 ? (
            <div className="rounded-xl border bg-card p-12 text-center">
              <MessageSquare className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-sm text-muted-foreground">Nenhum feedback registrado.</p>
            </div>
          ) : visibleFeedbacks.map((f, i) => (
            <motion.div key={f.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }}
              className="rounded-xl border bg-card p-5 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <TechAvatar techId={f.technicianId} name={f.technicianName} size="sm" />
                  <div>
                    <p className="text-sm font-semibold text-card-foreground">{f.technicianName}</p>
                    <p className="text-xs text-primary font-medium">{f.theme}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {f.visibility === 'publico' ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                  {new Date(f.date).toLocaleDateString('pt-BR')}
                </div>
              </div>
              <p className="text-sm text-card-foreground mb-2">{f.perception}</p>
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">Próximo passo: <span className="text-card-foreground">{f.nextStep}</span></p>
                <p className="text-xs text-muted-foreground">Por: {f.createdBy}</p>
              </div>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {state.scheduledFeedbacks.length === 0 ? (
            <div className="rounded-xl border bg-card p-12 text-center">
              <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-sm text-muted-foreground">Nenhum feedback agendado.</p>
            </div>
          ) : state.scheduledFeedbacks.map((sf, i) => (
            <motion.div key={sf.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}
              className={`rounded-xl border p-5 ${sf.completed ? 'bg-success/5 border-success/20' : 'bg-card border-warning/20'}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <TechAvatar techId={sf.technicianId} name={sf.technicianName} size="sm" />
                  <div>
                    <p className="text-sm font-semibold text-card-foreground">{sf.technicianName}</p>
                    <p className="text-xs text-muted-foreground">{sf.topic}</p>
                    <p className="text-xs text-muted-foreground">{new Date(sf.scheduledDate).toLocaleDateString('pt-BR')}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!sf.notified && !sf.completed && hasRole(['admin', 'gerente']) && (
                    <button onClick={() => markFeedbackNotified(sf.id)}
                      className="flex items-center gap-1 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/20 transition-colors">
                      <Bell className="h-3 w-3" /> Notificar
                    </button>
                  )}
                  {sf.notified && !sf.completed && <span className="text-xs text-primary">✅ Notificado</span>}
                  {!sf.completed && hasRole(['admin', 'gerente']) && (
                    <button onClick={() => markFeedbackCompleted(sf.id)}
                      className="flex items-center gap-1 rounded-lg bg-success/10 px-3 py-1.5 text-xs font-medium text-success hover:bg-success/20 transition-colors">
                      <CheckCircle className="h-3 w-3" /> Concluir
                    </button>
                  )}
                  {sf.completed && <span className="text-xs font-medium text-success">✅ Concluído</span>}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
