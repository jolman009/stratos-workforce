import { ReactNode } from 'react';
import { ChevronRight, Info, Send } from 'lucide-react';
import Layout from '../../components/Layout';
import { countLeaveDays } from '../../api/admin';
import { getTodayDateInputValue } from '../../lib/format';
import { LeaveType, Screen, User } from '../../types';
import { RuleWarnings } from './TimeOffDetailScreen';
import { balanceFor, leftText, type TimeOffController } from './useTimeOff';

interface NewRequestScreenProps {
  banner?: ReactNode;
  onNavigate: (screen: Screen) => void;
  timeOff: Pick<TimeOffController, 'balances' | 'rules' | 'form' | 'setForm' | 'formError' | 'formWarnings' | 'isSubmitting' | 'submit'>;
  user: User;
}

/** The time-off request form. Problems are shown on the form so nothing typed is lost. */
export function NewRequestScreen({ banner, onNavigate, timeOff, user }: NewRequestScreenProps) {
  const { balances, rules, form, setForm, formError, formWarnings, isSubmitting, submit } = timeOff;
  const vacation = balanceFor(balances, 'Vacation');
  const typeBalance = balanceFor(balances, form.type);
  const notice = rules.noticeDays[form.type];
  const noticeText =
    form.type === 'Sick' || form.type === 'Bereavement'
      ? `${form.type} leave never needs notice.`
      : notice > 0
        ? `${form.type} needs ${notice} day${notice === 1 ? '' : 's'}’ notice.`
        : `${form.type} doesn’t need any notice. Earlier is still kinder to your team.`;
  const weekdaysOnly = rules.countDays === 'weekdays';

  return (
    <Layout currentScreen="time-off" onNavigate={onNavigate} user={user} title="New Request" showBottomBar={false} banner={banner}>
      <section className="mb-10">
        <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary to-primary-container p-8 text-white shadow-lg">
          <div className="relative z-10">
            <h2 className="text-3xl font-extrabold tracking-tight mb-2">Plan Your Rest</h2>
            <p className="text-on-primary-container font-light leading-relaxed max-w-md">
              Submit your request for time off.{' '}
              {vacation && (
                <>
                  {vacation.left != null && vacation.left < 0 ? 'You’re ' : 'You have '}
                  <span className="font-bold text-white">{leftText(vacation)}</span>
                  {vacation.left != null && vacation.left < 0 ? ' your vacation for this year.' : ' of vacation this year.'}
                </>
              )}
            </p>
          </div>
          <div className="absolute -right-10 -bottom-10 w-48 h-48 bg-white/10 rounded-full blur-3xl"></div>
        </div>
      </section>
      <form className="space-y-8" onSubmit={submit}>
        <div className="space-y-4">
          <label className="block font-headline font-bold text-lg tracking-tight text-on-surface">Type of Leave</label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="relative group">
              <select
                className="w-full h-14 pl-4 pr-10 bg-surface-container-highest border-none rounded-xl text-on-surface font-medium appearance-none focus:ring-2 focus:ring-primary/20 transition-all cursor-pointer"
                value={form.type}
                onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value as LeaveType }))}
              >
                <option>Vacation</option>
                <option>Sick</option>
                <option>Personal</option>
                <option>Bereavement</option>
              </select>
              <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none">
                <ChevronRight size={20} className="rotate-90 text-on-surface-variant" />
              </div>
            </div>
            <div className="bg-surface-container-low p-4 rounded-xl flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center">
                <Info className="text-primary" size={20} />
              </div>
              <span className="text-xs font-medium text-on-surface-variant leading-tight">{noticeText}</span>
            </div>
          </div>
        </div>
        <div className="bg-surface-container-low p-6 rounded-xl space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant px-1">Start Date</label>
              <input className="w-full h-12 bg-surface-container-lowest border border-outline-variant/30 rounded-lg px-4 font-medium focus:ring-0 focus:border-primary transition-colors" type="date" min={getTodayDateInputValue()} value={form.startDate} onChange={(event) => setForm((prev) => ({ ...prev, startDate: event.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant px-1">End Date</label>
              <input className="w-full h-12 bg-surface-container-lowest border border-outline-variant/30 rounded-lg px-4 font-medium focus:ring-0 focus:border-primary transition-colors" type="date" min={form.startDate || getTodayDateInputValue()} value={form.endDate} onChange={(event) => setForm((prev) => ({ ...prev, endDate: event.target.value }))} />
            </div>
          </div>
          {form.startDate && form.endDate && form.endDate >= form.startDate && (
            <div className="rounded-xl bg-surface-container-lowest p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Estimated Duration</p>
                <p className="text-lg font-headline font-bold text-primary">{countLeaveDays(form.startDate, form.endDate, rules.countDays)} {weekdaysOnly ? 'weekday' : 'day'}
                  {countLeaveDays(form.startDate, form.endDate, rules.countDays) === 1 ? '' : 's'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">{form.type} this year</p>
                <p className="text-sm font-semibold text-on-surface">{leftText(typeBalance)}</p>
              </div>
            </div>
          )}
        </div>
        <div className="space-y-3">
          <label className="block font-headline font-bold text-lg tracking-tight text-on-surface">
            Reason/Notes <span className="text-on-surface-variant font-normal text-sm">(Optional)</span>
          </label>
          <textarea className="w-full bg-surface-container-highest border-none rounded-xl p-4 text-on-surface placeholder:text-outline focus:ring-2 focus:ring-primary/20 transition-all resize-none" placeholder="Briefly describe the reason for your request..." rows={4} value={form.notes} onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}></textarea>
        </div>
        {formWarnings.length > 0 && <RuleWarnings warnings={formWarnings} note="You can still send it. Your manager sees these notes and decides." />}
        {formError && <p className="text-sm font-medium text-error">{formError}</p>}
        <div className="pt-6 flex flex-col gap-4">
          <button type="submit" disabled={isSubmitting} className="w-full h-14 disabled:opacity-60 bg-secondary text-white font-headline font-bold text-lg rounded-xl shadow-lg shadow-secondary/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2">
            {isSubmitting ? 'Sending…' : 'Submit Request'}
            <Send size={20} />
          </button>
          <button type="button" onClick={() => onNavigate('time-off')} className="w-full py-3 text-center text-on-surface-variant font-medium hover:text-primary transition-colors">
            Cancel
          </button>
        </div>
      </form>
    </Layout>
  );
}
