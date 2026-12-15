import { ReactNode } from 'react';
import Layout from '../../components/Layout';
import { ShiftCard } from '../../components/ShiftCard';
import { Screen, Shift, User } from '../../types';

interface HistoryScreenProps {
  banner?: ReactNode;
  onNavigate: (screen: Screen) => void;
  shifts: Shift[];
  user: User;
}

/** Recent Shifts: finished shifts built from the worker's clock punches. */
export function HistoryScreen({ banner, onNavigate, shifts, user }: HistoryScreenProps) {
  return (
    <Layout currentScreen="history" onNavigate={onNavigate} user={user} title="Recent Shifts" banner={banner}>
      <div className="flex justify-between items-center mb-6">
        <h2 className="font-headline text-2xl font-bold text-primary">Recent Shifts</h2>
        <span className="text-on-surface-variant font-label text-sm font-medium">Latest {shifts.length} records</span>
      </div>
      <div className="space-y-6">
        {shifts.map((shift) => (
          <ShiftCard key={shift.id} shift={shift} />
        ))}
      </div>
    </Layout>
  );
}
