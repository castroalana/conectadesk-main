import { useEffect, useRef, useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { Search, Plus, UserCheck, UserX, Settings, Trash2, UserPlus, X, Save, Camera, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { TechLevel, CareerTrack, TechnicianProfile } from '@/types';
import { toast } from 'sonner';
import TechAvatar from '@/components/TechAvatar';

// Comprime imagem em JPEG base64 (~512px, qualidade 0.85)
async function fileToCompressedDataUrl(file: File, maxSize = 512, quality = 0.85): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = dataUrl;
  });
  const ratio = Math.min(1, maxSize / Math.max(img.width, img.height));
  const w = Math.round(img.width * ratio);
  const h = Math.round(img.height * ratio);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

const levelLabel: Record<string, string> = { junior: 'Júnior', pleno: 'Pleno', senior: 'Sênior' };
const trackLabel: Record<string, string> = { especialista_suporte: 'Especialista Suporte', lideranca: 'Liderança', implantacao: 'Implantação', desenvolvimento: 'Desenvolvimento', comercial: 'Comercial', '': 'Não definida' };

export default function TechniciansPage() {
  const { getTechnicianNames, getProfile, selectedMonth, getMonthData, updateProfile, getRanking, createTechnicianManual, removeTechnician, state } = useData();
  const { hasRole } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ativo' | 'inativo'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [newTech, setNewTech] = useState({ name: '', email: '', password: '', cargo: 'Técnico de Suporte', level: 'junior' as TechLevel, careerTrack: '' as CareerTrack });
  const navigate = useNavigate();

  const allTechs = Object.entries(state.profiles);
  const ranking = getRanking(selectedMonth);

  const filtered = allTechs.filter(([_, p]) => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createTechnicianManual({
      name: newTech.name,
      email: newTech.email,
      password: newTech.password,
      cargo: newTech.cargo,
      level: newTech.level,
      careerTrack: newTech.careerTrack,
      objective: '',
      objectiveDeadline: '6_meses',
      objectiveProgress: 0,
      status: 'ativo',
    });
    setNewTech({ name: '', email: '', password: '', cargo: 'Técnico de Suporte', level: 'junior', careerTrack: '' });
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Gestão de Técnicos</h1>
          <p className="text-sm text-muted-foreground">{allTechs.filter(([_, p]) => p.status === 'ativo').length} ativos</p>
        </div>
        {hasRole(['admin', 'gerente']) && (
          <button onClick={() => setShowCreateForm(!showCreateForm)}
            className="flex items-center gap-2 rounded-lg gradient-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity">
            <UserPlus className="h-4 w-4" /> Novo Técnico
          </button>
        )}
      </div>

      {/* Create Form */}
      {showCreateForm && (
        <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} onSubmit={handleCreate}
          className="rounded-xl border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-card-foreground flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" /> Cadastrar Técnico
            </h2>
            <button type="button" onClick={() => setShowCreateForm(false)} className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Nome completo</label>
              <input value={newTech.name} onChange={e => setNewTech({ ...newTech, name: e.target.value })} required
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Email (login)</label>
              <input type="email" value={newTech.email} onChange={e => setNewTech({ ...newTech, email: e.target.value })} required
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Senha</label>
              <input type="password" value={newTech.password} onChange={e => setNewTech({ ...newTech, password: e.target.value })} required
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Cargo</label>
              <input value={newTech.cargo} onChange={e => setNewTech({ ...newTech, cargo: e.target.value })}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Nível</label>
              <select value={newTech.level} onChange={e => setNewTech({ ...newTech, level: e.target.value as TechLevel })}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="junior">Júnior</option>
                <option value="pleno">Pleno</option>
                <option value="senior">Sênior</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Trilha de Carreira</label>
              <select value={newTech.careerTrack} onChange={e => setNewTech({ ...newTech, careerTrack: e.target.value as CareerTrack })}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="">Não definida</option>
                <option value="especialista_suporte">Especialista Suporte</option>
                <option value="lideranca">Liderança</option>
                <option value="implantacao">Implantação</option>
                <option value="desenvolvimento">Desenvolvimento</option>
                <option value="comercial">Comercial</option>
              </select>
            </div>
          </div>
          <div className="flex gap-3">
            <button type="submit" className="rounded-lg gradient-primary px-6 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">Cadastrar</button>
            <button type="button" onClick={() => setShowCreateForm(false)} className="rounded-lg bg-muted px-6 py-2 text-sm font-medium text-muted-foreground">Cancelar</button>
          </div>
        </motion.form>
      )}

      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar técnico..."
            className="w-full rounded-lg border border-input bg-background pl-10 pr-4 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
        </div>
        {(['all', 'ativo', 'inativo'] as const).map(s => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${statusFilter === s ? 'gradient-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
            {s === 'all' ? 'Todos' : s.charAt(0).toUpperCase() + s.slice(1) + 's'}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border bg-card p-12 text-center">
          <p className="text-sm text-muted-foreground">Nenhum técnico encontrado.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(([id, p], i) => {
            const rank = ranking.find(r => r.id === id);
            const isEditing = editingId === id;

            return (
              <motion.div key={id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
                className="rounded-xl border bg-card p-5 hover:shadow-lg transition-all duration-300">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate(`/tecnicos/${id}`)}>
                    <TechAvatar techId={id} name={p.name} size="md" />
                    <div>
                      <p className="text-sm font-semibold text-card-foreground">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{p.cargo}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {hasRole(['admin', 'gerente']) && (
                      <>
                        <button onClick={() => setEditingId(isEditing ? null : id)} className="text-muted-foreground hover:text-primary transition-colors">
                          <Settings className="h-4 w-4" />
                        </button>
                        {deleteConfirm === id ? (
                          <div className="flex items-center gap-1">
                            <button onClick={() => { removeTechnician(id); setDeleteConfirm(null); }}
                              className="text-xs text-destructive font-medium">Sim</button>
                            <button onClick={() => setDeleteConfirm(null)}
                              className="text-xs text-muted-foreground">Não</button>
                          </div>
                        ) : (
                          <button onClick={() => setDeleteConfirm(id)} className="text-muted-foreground hover:text-destructive transition-colors">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </>
                    )}
                    {p.status === 'ativo' ? <UserCheck className="h-4 w-4 text-success" /> : <UserX className="h-4 w-4 text-destructive" />}
                  </div>
                </div>

                {isEditing ? (
                  <TechnicianEditor
                    profile={p}
                    onSave={(patch) => {
                      updateProfile(id, patch);
                      toast.success('Dados salvos com sucesso.');
                      setEditingId(null);
                    }}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">Nível</span>
                      <span className="font-medium text-card-foreground">{levelLabel[p.level]}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">Trilha</span>
                      <span className="font-medium text-card-foreground">{trackLabel[p.careerTrack]}</span>
                    </div>
                    {p.email && (
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Login</span>
                        <span className="font-medium text-card-foreground">{p.email}</span>
                      </div>
                    )}
                    {rank && (
                      <>
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Ranking</span>
                          <span className="font-bold text-primary">#{rank.rank}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Pontuação</span>
                          <span className="font-display font-bold text-accent">{rank.finalScore}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">NPS</span>
                          <span className="font-medium text-primary">{rank.nps}%</span>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// --- Editor inline com botão Salvar ---
interface TechnicianEditorProps {
  profile: TechnicianProfile;
  onSave: (patch: Partial<TechnicianProfile>) => void;
  onCancel: () => void;
}

function TechnicianEditor({ profile, onSave, onCancel }: TechnicianEditorProps) {
  const { updateProfile } = useData();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [avatar, setAvatar] = useState<string | undefined>(profile.avatar);
  const [form, setForm] = useState({
    email: profile.email || '',
    password: profile.password || '',
    level: profile.level,
    careerTrack: profile.careerTrack,
    objective: profile.objective || '',
    status: profile.status,
  });

  useEffect(() => {
    setAvatar(profile.avatar);
    setForm({
      email: profile.email || '',
      password: profile.password || '',
      level: profile.level,
      careerTrack: profile.careerTrack,
      objective: profile.objective || '',
      status: profile.status,
    });
  }, [profile.id]);

  const handlePickFile = () => fileRef.current?.click();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Selecione uma imagem.'); return; }
    setUploading(true);
    try {
      const compressed = await fileToCompressedDataUrl(file);
      setAvatar(compressed);
      // Salva imediatamente para refletir em todo o app
      updateProfile(profile.id, { avatar: compressed });
      toast.success('Foto atualizada!');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao processar imagem');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleRemoveAvatar = () => {
    setAvatar(undefined);
    updateProfile(profile.id, { avatar: '' });
    toast.success('Foto removida.');
  };

  const handleSave = () => {
    onSave({
      email: form.email.trim(),
      password: form.password,
      level: form.level,
      careerTrack: form.careerTrack,
      objective: form.objective.trim(),
      status: form.status,
    });
  };

  return (
    <div className="space-y-2 border-t border-border pt-3">
      {/* Foto */}
      <div className="flex items-center gap-3 pb-2">
        <TechAvatar src={avatar} name={profile.name} size="md" />
        <div className="flex flex-col gap-1">
          <button type="button" onClick={handlePickFile} disabled={uploading}
            className="inline-flex items-center gap-1 rounded gradient-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
            {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}
            {avatar ? 'Trocar foto' : 'Adicionar foto'}
          </button>
          {avatar && (
            <button type="button" onClick={handleRemoveAvatar}
              className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-destructive">
              <Trash2 className="h-3 w-3" /> Remover
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
        </div>
      </div>

      <div>
        <label className="text-xs text-muted-foreground">Email</label>
        <input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}
          className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground" placeholder="email@exemplo.com" />
      </div>
      <div>
        <label className="text-xs text-muted-foreground">Senha</label>
        <input type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}
          className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground" placeholder="Nova senha" />
      </div>
      <div>
        <label className="text-xs text-muted-foreground">Nível</label>
        <select value={form.level} onChange={e => setForm({ ...form, level: e.target.value as TechLevel })}
          className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground">
          <option value="junior">Júnior</option>
          <option value="pleno">Pleno</option>
          <option value="senior">Sênior</option>
        </select>
      </div>
      <div>
        <label className="text-xs text-muted-foreground">Trilha de Carreira</label>
        <select value={form.careerTrack} onChange={e => setForm({ ...form, careerTrack: e.target.value as CareerTrack })}
          className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground">
          <option value="">Não definida</option>
          <option value="especialista_suporte">Especialista Suporte</option>
          <option value="lideranca">Liderança</option>
          <option value="implantacao">Implantação</option>
          <option value="desenvolvimento">Desenvolvimento</option>
          <option value="comercial">Comercial</option>
        </select>
      </div>
      <div>
        <label className="text-xs text-muted-foreground">Objetivo</label>
        <input value={form.objective} onChange={e => setForm({ ...form, objective: e.target.value })}
          className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground" placeholder="Objetivo profissional" />
      </div>
      <div>
        <label className="text-xs text-muted-foreground">Status</label>
        <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value as 'ativo' | 'inativo' })}
          className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground">
          <option value="ativo">Ativo</option>
          <option value="inativo">Inativo</option>
        </select>
      </div>
      <div className="flex gap-2 pt-2">
        <button onClick={handleSave}
          className="flex-1 flex items-center justify-center gap-1 rounded gradient-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90">
          <Save className="h-3 w-3" /> Salvar
        </button>
        <button onClick={onCancel}
          className="rounded bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/80">
          Cancelar
        </button>
      </div>
    </div>
  );
}
