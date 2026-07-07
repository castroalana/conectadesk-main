import { useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import TechAvatar from './TechAvatar';
import { Camera, KeyRound, Save, Loader2, Trash2, Mail } from 'lucide-react';
import { toast } from 'sonner';

const MAX_AVATAR_BYTES = 800 * 1024; // ~800KB após compressão

/**
 * Comprime e converte uma imagem em base64 (JPEG) com tamanho máximo controlado.
 */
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
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

interface AccountSettingsProps {
  /** Quando o admin/gerente edita outro técnico, recebe esse ID. Caso contrário, usa o usuário logado. */
  targetTechId?: string;
}

export default function AccountSettings({ targetTechId }: AccountSettingsProps) {
  const { user, updateOwnAvatar, changeOwnPassword, changeOwnEmail, isRemote } = useAuth();
  const { updateProfile, getProfile } = useData();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const [emailPwd, setEmailPwd] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  const editingSelf = !targetTechId || targetTechId === user?.id;
  const targetProfile = targetTechId ? getProfile(targetTechId) : undefined;
  const currentAvatar = editingSelf ? user?.avatar : targetProfile?.avatar;
  const targetName = editingSelf ? user?.name : targetProfile?.name;

  const handlePick = () => fileRef.current?.click();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Selecione uma imagem.');
      return;
    }
    setUploading(true);
    try {
      const compressed = await fileToCompressedDataUrl(file);
      if (compressed.length > MAX_AVATAR_BYTES * 1.4) {
        toast.error('Imagem muito grande. Tente uma menor.');
        return;
      }
      if (editingSelf) {
        await updateOwnAvatar(compressed);
      } else if (targetTechId) {
        // Admin alterando avatar de outro técnico (só localStorage por enquanto)
        updateProfile(targetTechId, { avatar: compressed });
      }
      toast.success('Foto atualizada!');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao processar imagem');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleRemove = async () => {
    if (editingSelf) await updateOwnAvatar('');
    else if (targetTechId) updateProfile(targetTechId, { avatar: '' });
    toast.success('Foto removida.');
  };

  const handleChangePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.length < 6) { toast.error('A nova senha precisa ter ao menos 6 caracteres.'); return; }
    if (newPwd !== confirmPwd) { toast.error('Confirmação não confere.'); return; }
    setSavingPwd(true);
    const r = await changeOwnPassword(currentPwd, newPwd);
    setSavingPwd(false);
    if (r.ok) {
      toast.success('Senha alterada com sucesso!');
      setCurrentPwd(''); setNewPwd(''); setConfirmPwd(''); setShowPwd(false);
    } else {
      toast.error(r.message || 'Não foi possível alterar a senha.');
    }
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = newEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error('Informe um e-mail válido.');
      return;
    }
    if (email === user?.email) {
      toast.error('O novo e-mail é igual ao atual.');
      return;
    }
    setSavingEmail(true);
    const r = await changeOwnEmail(emailPwd, email);
    setSavingEmail(false);
    if (r.ok) {
      toast.success('E-mail alterado com sucesso! Use-o no próximo login.');
      setEmailPwd(''); setNewEmail(''); setShowEmail(false);
    } else {
      toast.error(r.message || 'Não foi possível alterar o e-mail.');
    }
  };

  return (
    <div className="rounded-xl border bg-card p-5 space-y-5">
      <h3 className="font-display text-base font-semibold text-card-foreground">Conta e Foto</h3>

      <div className="flex items-center gap-4">
        <TechAvatar src={currentAvatar} name={targetName} size="xl" />
        <div className="flex-1 space-y-2">
          <p className="text-sm font-medium text-card-foreground">{targetName}</p>
          <p className="text-xs text-muted-foreground">
            Foto JPG/PNG. Será mostrada em todos os lugares onde {editingSelf ? 'você aparece' : 'esse técnico aparece'}.
          </p>
          <div className="flex flex-wrap gap-2">
            <button onClick={handlePick} disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-lg gradient-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
              {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}
              {currentAvatar ? 'Trocar foto' : 'Adicionar foto'}
            </button>
            {currentAvatar && (
              <button onClick={handleRemove}
                className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/80">
                <Trash2 className="h-3 w-3" /> Remover
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
        </div>
      </div>

      {editingSelf && (
        <div className="border-t border-border pt-4 space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs text-muted-foreground">E-mail atual:</span>
            <span className="text-xs font-medium text-card-foreground">{user?.email}</span>
          </div>

          {!showEmail ? (
            <button onClick={() => setShowEmail(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-card-foreground hover:bg-muted">
              <Mail className="h-3 w-3" /> Alterar e-mail
            </button>
          ) : (
            <form onSubmit={handleChangeEmail} className="space-y-3 max-w-sm">
              <p className="text-xs text-muted-foreground">
                {isRemote
                  ? 'O novo e-mail será salvo no banco e usado para login.'
                  : 'Modo offline: e-mail alterado apenas neste navegador.'}
              </p>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Novo e-mail</label>
                <input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} required
                  className="w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Senha atual (confirmação)</label>
                <input type="password" value={emailPwd} onChange={e => setEmailPwd(e.target.value)} required
                  className="w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={savingEmail}
                  className="inline-flex items-center gap-1.5 rounded gradient-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
                  {savingEmail ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                  Salvar novo e-mail
                </button>
                <button type="button" onClick={() => { setShowEmail(false); setEmailPwd(''); setNewEmail(''); }}
                  className="rounded bg-muted px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted/80">
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {!showPwd ? (
            <button onClick={() => setShowPwd(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-card-foreground hover:bg-muted">
              <KeyRound className="h-3 w-3" /> Alterar senha
            </button>
          ) : (
            <form onSubmit={handleChangePwd} className="space-y-3 max-w-sm">
              <p className="text-xs text-muted-foreground">
                {isRemote
                  ? 'A nova senha será salva no banco de dados do cPanel.'
                  : 'Modo offline: senha alterada apenas neste navegador.'}
              </p>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Senha atual</label>
                <input type="password" value={currentPwd} onChange={e => setCurrentPwd(e.target.value)} required
                  className="w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Nova senha</label>
                <input type="password" value={newPwd} onChange={e => setNewPwd(e.target.value)} required minLength={6}
                  className="w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Confirmar nova senha</label>
                <input type="password" value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} required minLength={6}
                  className="w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={savingPwd}
                  className="inline-flex items-center gap-1.5 rounded gradient-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
                  {savingPwd ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                  Salvar nova senha
                </button>
                <button type="button" onClick={() => { setShowPwd(false); setCurrentPwd(''); setNewPwd(''); setConfirmPwd(''); }}
                  className="rounded bg-muted px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted/80">
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
