import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import AccountSettings from '@/components/AccountSettings';
import { UserCog } from 'lucide-react';

export default function MyAccountPage() {
  const { user } = useAuth();
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-2xl mx-auto space-y-6"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <UserCog className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Minha Conta</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie sua foto de perfil e altere sua senha. Logado como{' '}
            <span className="capitalize font-medium text-foreground">{user?.role}</span>.
          </p>
        </div>
      </div>

      <AccountSettings />
    </motion.div>
  );
}
