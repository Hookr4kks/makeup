// Configuração pública do site estático. Nada aqui é segredo: a segurança fica nas regras do Firestore.

export const firebaseConfig = {
  apiKey: 'AIzaSyBa3Nf7XuXtb6B7S3QPzxOmFHoOsG2JhzM',
  authDomain: 'makeup-9ce3a.firebaseapp.com',
  projectId: 'makeup-9ce3a',
  storageBucket: 'makeup-9ce3a.firebasestorage.app',
  messagingSenderId: '230709430976',
  appId: '1:230709430976:web:8b65b509826fe7e9b33b25',
};

// Contas administradoras. Devem ser as mesmas usadas nas regras do Firestore.
export const ADMIN_EMAILS = ['marlonflgodoi4@gmail.com', 'administardormakeup@gmail.com'];

// Regras do negócio. Altere aqui para mudar horários, antecedência etc.
export const BUSINESS = {
  openDays: [2, 3, 4, 5, 6], // 0 = domingo ... 6 = sábado
  openTime: '09:00',
  closeTime: '18:00',
  slotStepMinutes: 30,
  lockGranularityMinutes: 15,
  bufferMinutes: 0,
  minNoticeMinutes: 120,
  maxDaysAhead: 60,
  maxActiveBookingsPerUser: 3,
};

export const STATUS = {
  REQUESTED: 'solicitado',
  CONFIRMED: 'confirmado',
  COMPLETED: 'concluido',
  CANCELLED: 'cancelado',
};

export const ACTIVE_STATUSES = [STATUS.REQUESTED, STATUS.CONFIRMED];

export const ALLOWED_TRANSITIONS = {
  [STATUS.REQUESTED]: [STATUS.CONFIRMED, STATUS.CANCELLED],
  [STATUS.CONFIRMED]: [STATUS.COMPLETED, STATUS.CANCELLED],
  [STATUS.COMPLETED]: [],
  [STATUS.CANCELLED]: [],
};

export const STATUS_LABELS = {
  [STATUS.REQUESTED]: 'Aguardando confirmação',
  [STATUS.CONFIRMED]: 'Confirmado',
  [STATUS.COMPLETED]: 'Concluído',
  [STATUS.CANCELLED]: 'Cancelado',
};

export const ACTION_LABELS = {
  [STATUS.CONFIRMED]: 'Confirmar',
  [STATUS.COMPLETED]: 'Concluir',
  [STATUS.CANCELLED]: 'Cancelar',
};
