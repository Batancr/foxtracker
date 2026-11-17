export type EventType = 
  | 'match_start'
  | 'opponent_spend'
  | 'correction'
  | 'match_marker';

export interface LedgerEvent {
  id: string;
  matchTime: number;
  realTimestamp: string;
  type: EventType;
  amount?: number;
  targetEventId?: string;
  inputMethod: 'keyboard' | 'touch' | 'voice' | 'system';
  rawInput?: string;
}

export class EventLedger {
  private events: LedgerEvent[] = [];
  private counter: number = 1;

  public addEvent(eventData: Omit<LedgerEvent, 'id' | 'realTimestamp'>): LedgerEvent {
    const event: LedgerEvent = {
      ...eventData,
      id: `event_${String(this.counter++).padStart(5, '0')}`,
      realTimestamp: new Date().toISOString(),
    };
    this.events.push(event);
    return event;
  }

  public getEvents(): LedgerEvent[] {
    return [...this.events];
  }

  public undoLast(): LedgerEvent | null {
    const activeEvents = this.events.filter(e => e.type !== 'match_start');
    if (activeEvents.length === 0) return null;

    const lastEvent = activeEvents[activeEvents.length - 1];
    this.events = this.events.filter(e => e.id !== lastEvent.id);
    return lastEvent;
  }

  public reset(): void {
    this.events = [];
    this.counter = 1;
  }
}
