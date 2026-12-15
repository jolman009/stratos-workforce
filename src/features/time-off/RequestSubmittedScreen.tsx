import { ReactNode } from 'react';
import { CheckCircle2, Eye, Home } from 'lucide-react';
import Layout from '../../components/Layout';
import { Screen, TimeOffRequest, User } from '../../types';

interface RequestSubmittedScreenProps {
  banner?: ReactNode;
  lastSubmitted: TimeOffRequest | null;
  onNavigate: (screen: Screen) => void;
  /** Open the request just sent. */
  onViewStatus: () => void;
  user: User;
}

/** Shown right after a time-off request is sent. */
export function RequestSubmittedScreen({ banner, lastSubmitted, onNavigate, onViewStatus, user }: RequestSubmittedScreenProps) {
  return (
    <Layout currentScreen="dashboard" onNavigate={onNavigate} user={user} title="Request Submitted" showBottomBar={false} banner={banner}>
      <div className="relative overflow-hidden bg-surface-container-low rounded-xl p-8 md:p-16 text-center">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-secondary-container/20 rounded-full blur-3xl"></div>
        <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-64 h-64 bg-primary-container/10 rounded-full blur-3xl"></div>
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-24 h-24 mb-8 flex items-center justify-center rounded-full bg-secondary text-on-secondary shadow-[0px_20px_40px_rgba(27,109,36,0.15)]">
            <CheckCircle2 size={48} />
          </div>
          <h1 className="font-headline font-extrabold text-4xl md:text-5xl text-primary mb-6 tracking-tight">Request Submitted</h1>
          <p className="font-body text-lg md:text-xl text-on-surface-variant max-w-lg mx-auto mb-12 leading-relaxed">
            {lastSubmitted ? <>Your request for <span className="font-bold text-on-surface">{lastSubmitted.type} ({lastSubmitted.dates})</span> has been sent to your manager for approval.</> : 'Your latest request has been sent to your manager for approval.'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-md">
            <button type="button" onClick={onViewStatus} className="flex items-center justify-center gap-2 bg-primary text-white font-semibold py-4 px-8 rounded-xl hover:opacity-90 active:scale-95 transition-all shadow-[0px_20px_40px_rgba(7,30,39,0.06)]">
              <Eye size={20} />
              View Status
            </button>
            <button type="button" onClick={() => onNavigate('dashboard')} className="flex items-center justify-center gap-2 bg-surface-container-highest text-primary font-semibold py-4 px-8 rounded-xl hover:bg-surface-container transition-all">
              <Home size={20} />
              Back to Home
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}
