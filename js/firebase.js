import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
} from 'https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  runTransaction,
  setDoc,
  writeBatch,
  serverTimestamp,
  updateDoc,
} from 'https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js';

import {
  firebaseConfig,
  ADMIN_EMAILS,
  BUSINESS,
  ACTIVE_STATUSES,
  ALLOWED_TRANSITIONS,
  STATUS,
} from './config.js';
import {
  todayInTZ,
  isValidDate,
  toSpDate,
  weekdayOf,
  addDays,
  timeToMinutes,
  minutesToTime,
  lockIdsFor,
  generateCode,
} from './utils.js';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export class BookingError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

// ---------- Autenticação ----------

export const onUser = (callback) => onAuthStateChanged(auth, callback);

export const isAdmin = (user) => Boolean(user) && ADMIN_EMAILS.includes(user.email) && user.emailVerified === true;

export async function loginWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export const logout = () => signOut(auth);

const AUTH_MESSAGES = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/invalid-login-credentials': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'Informe um e-mail válido.',
  'auth/email-already-in-use': 'Já existe uma conta com este e-mail. Tente entrar.',
  'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde um pouco e tente de novo.',
  'auth/network-request-failed': 'Sem conexão. Verifique sua internet.',
  'auth/operation-not-allowed': 'Login com e-mail e senha não está ativado no Firebase.',
};

function authError(error) {
  return new BookingError(AUTH_MESSAGES[error.code] || 'Não foi possível concluir. Tente novamente.', 'auth');
}

export async function loginWithEmail(email, password) {
  try {
    const result = await signInWithEmailAndPassword(auth, email, password);
    return result.user;
  } catch (error) {
    throw authError(error);
  }
}

/** Cria a conta, grava o nome e envia o e-mail de verificação. */
export async function signUpWithEmail(name, email, password) {
  try {
    const { user } = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(user, { displayName: name });
    await sendEmailVerification(user);
    return user;
  } catch (error) {
    throw authError(error);
  }
}

export async function resetPassword(email) {
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error) {
    throw authError(error);
  }
}

// ---------- Serviços ----------

function mapService(snap) {
  const data = snap.data();
  return {
    id: snap.id,
    name: data.name || '',
    description: data.description || '',
    priceCents: Number(data.priceCents) || 0,
    durationMinutes: Number(data.durationMinutes) || 0,
    active: data.active === true,
  };
}

export async function listActiveServices() {
  const snap = await getDocs(query(collection(db, 'services'), where('active', '==', true)));
  return snap.docs.map(mapService).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export async function getActiveService(id) {
  const snap = await getDoc(doc(db, 'services', id));
  if (!snap.exists() || snap.data().active !== true) {
    throw new BookingError('Este serviço não está disponível para agendamento.', 'service');
  }
  return mapService(snap);
}

// ---------- Disponibilidade ----------

async function isDateBlocked(date) {
  const snap = await getDoc(doc(db, 'blockedDates', date));
  return snap.exists();
}

async function getDayLockIds(date) {
  const snap = await getDocs(query(collection(db, 'slotLocks'), where('date', '==', date)));
  return new Set(snap.docs.map((d) => d.id));
}

export async function getAvailableSlots(service, date) {
  if (!isValidDate(date)) throw new BookingError('Data inválida.', 'input');

  const today = todayInTZ();
  if (date < today || date > addDays(today, BUSINESS.maxDaysAhead)) return [];
  if (!BUSINESS.openDays.includes(weekdayOf(date))) return [];
  if (await isDateBlocked(date)) return [];

  const open = timeToMinutes(BUSINESS.openTime);
  const close = timeToMinutes(BUSINESS.closeTime);
  const earliest = Date.now() + BUSINESS.minNoticeMinutes * 60 * 1000;
  const occupied = await getDayLockIds(date);

  const slots = [];
  for (let start = open; start + service.durationMinutes <= close; start += BUSINESS.slotStepMinutes) {
    if (toSpDate(date, minutesToTime(start)).getTime() < earliest) continue;

    const ids = lockIdsFor(
      date,
      start,
      start + service.durationMinutes + BUSINESS.bufferMinutes,
      BUSINESS.lockGranularityMinutes,
    );
    if (ids.some((id) => occupied.has(id))) continue;

    slots.push(minutesToTime(start));
  }
  return slots;
}

/** Lista todos os serviços, inclusive inativos. Só a administradora consegue (ver firestore.rules). */
export async function listAllServices() {
  const snap = await getDocs(collection(db, 'services'));
  return snap.docs.map(mapService).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** Cria (id = null) ou atualiza um serviço. Só a administradora pode gravar. */
export async function saveService(id, data) {
  const ref = id ? doc(db, 'services', id) : doc(collection(db, 'services'));
  await setDoc(
    ref,
    { ...data, updatedAt: serverTimestamp(), ...(id ? {} : { createdAt: serverTimestamp() }) },
    { merge: true },
  );
  return ref.id;
}

// ---------- Agendamentos (cliente) ----------

async function countActiveAppointments(uid) {
  const snap = await getDocs(query(collection(db, 'appointments'), where('userId', '==', uid)));
  const today = todayInTZ();
  return snap.docs.filter((d) => ACTIVE_STATUSES.includes(d.data().status) && d.data().date >= today).length;
}

/** Cria a reserva. A transação falha se algum bloqueio de horário já existir. */
export async function createAppointment(user, input, service) {
  const { date, time } = input;
  const today = todayInTZ();

  if (!isValidDate(date) || date < today || date > addDays(today, BUSINESS.maxDaysAhead)) {
    throw new BookingError('Data fora do período de agendamento.', 'date');
  }
  if (!BUSINESS.openDays.includes(weekdayOf(date))) throw new BookingError('Não atendemos nesse dia.', 'date');
  if (await isDateBlocked(date)) throw new BookingError('Esta data não está disponível para agendamento.', 'date');

  const startMin = timeToMinutes(time);
  const endMin = startMin + service.durationMinutes;
  const open = timeToMinutes(BUSINESS.openTime);
  const close = timeToMinutes(BUSINESS.closeTime);

  if (startMin % BUSINESS.slotStepMinutes !== 0 || startMin < open || endMin > close) {
    throw new BookingError('Horário fora da grade de atendimento.', 'time');
  }
  if (toSpDate(date, time).getTime() < Date.now() + BUSINESS.minNoticeMinutes * 60 * 1000) {
    throw new BookingError('Este horário não aceita mais agendamentos.', 'time');
  }
  if ((await countActiveAppointments(user.uid)) >= BUSINESS.maxActiveBookingsPerUser) {
    throw new BookingError('Você já tem o máximo de agendamentos ativos. Fale com a Vivian para remarcar.', 'limit');
  }

  const lockIds = lockIdsFor(date, startMin, endMin + BUSINESS.bufferMinutes, BUSINESS.lockGranularityMinutes);
  const code = generateCode();
  const appointmentRef = doc(db, 'appointments', code);
  const clientRef = doc(db, 'clients', input.clientPhone);
  const lockRefs = lockIds.map((id) => doc(db, 'slotLocks', id));

  try {
    await runTransaction(db, async (transaction) => {
      const locks = await Promise.all(lockRefs.map((ref) => transaction.get(ref)));
      if (locks.some((snap) => snap.exists())) {
        throw new BookingError('Este horário acabou de ser reservado. Escolha outro horário.', 'slot-taken');
      }

      transaction.set(appointmentRef, {
        userId: user.uid,
        clientName: input.clientName,
        clientPhone: input.clientPhone,
        clientEmail: input.clientEmail,
        notes: input.notes,
        // Snapshot do serviço: mudanças futuras no serviço não alteram o histórico.
        serviceId: service.id,
        serviceName: service.name,
        servicePriceCents: service.priceCents,
        durationMinutes: service.durationMinutes,
        date,
        startTime: time,
        endTime: minutesToTime(endMin),
        status: STATUS.REQUESTED,
        lockIds,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      transaction.set(
        clientRef,
        {
          name: input.clientName,
          phone: input.clientPhone,
          email: input.clientEmail,
          userId: user.uid,
          lastBookingAt: serverTimestamp(),
        },
        { merge: true },
      );

      for (const ref of lockRefs) {
        transaction.set(ref, { date, appointmentId: code, createdAt: serverTimestamp() });
      }
    });
  } catch (error) {
    if (error instanceof BookingError) throw error;
    if (error.code === 'permission-denied') {
      throw new BookingError('Não foi possível confirmar. Saia e entre de novo com sua conta Google.', 'permission');
    }
    throw error;
  }

  return { code };
}

export async function getAppointmentById(code) {
  const snap = await getDoc(doc(db, 'appointments', code));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/** Agendamentos do próprio cliente, do mais próximo para o mais distante. */
export async function listMyAppointments(uid) {
  const snap = await getDocs(query(collection(db, 'appointments'), where('userId', '==', uid)));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
}

// ---------- Painel (administradora) ----------

export async function listAppointmentsBetween(start, end) {
  const snap = await getDocs(
    query(collection(db, 'appointments'), where('date', '>=', start), where('date', '<=', end)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((a) => a.adminHidden !== true)
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
}

export async function countAwaiting() {
  const snap = await getDocs(query(collection(db, 'appointments'), where('status', '==', STATUS.REQUESTED)));
  return snap.size;
}

/** Muda o status. Cancelar também apaga os bloqueios, liberando o horário. */
export async function changeStatus(appt, nextStatus) {
  if (!(ALLOWED_TRANSITIONS[appt.status] || []).includes(nextStatus)) {
    throw new BookingError(`Não é possível mudar de "${appt.status}" para "${nextStatus}".`, 'transition');
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'appointments', appt.id), { status: nextStatus, updatedAt: serverTimestamp() });
  if (nextStatus === STATUS.CANCELLED) {
    for (const id of appt.lockIds || []) batch.delete(doc(db, 'slotLocks', id));
  }
  await batch.commit();
}

/** Some da agenda da administradora. Só vale para cancelados: a cliente continua vendo o cancelamento. */
export async function hideAppointmentForAdmin(appt) {
  if (appt.status !== STATUS.CANCELLED) {
    throw new BookingError('Só é possível apagar agendamentos cancelados.', 'transition');
  }
  await updateDoc(doc(db, 'appointments', appt.id), { adminHidden: true, updatedAt: serverTimestamp() });
}

// ---------- Eventos manuais (administradora) ----------
// Compromissos que a própria Vivian cadastra (ex.: pausa, compromisso pessoal).
// Eles reservam os mesmos bloqueios de horário, então clientes não conseguem agendar por cima.

export async function listEventsBetween(start, end) {
  const snap = await getDocs(query(collection(db, 'events'), where('date', '>=', start), where('date', '<=', end)));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
}

export async function createManualEvent(input) {
  const { date, startTime, endTime, title, notes } = input;

  if (!isValidDate(date)) throw new BookingError('Data inválida.', 'input');
  if (!title) throw new BookingError('Informe um título para o evento.', 'input');
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
    throw new BookingError('Informe o horário de início e de fim.', 'input');
  }

  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (endMin <= startMin) throw new BookingError('O horário de fim precisa ser depois do início.', 'input');

  const lockIds = lockIdsFor(date, startMin, endMin, BUSINESS.lockGranularityMinutes);
  const occupied = await getDayLockIds(date);
  if (lockIds.some((id) => occupied.has(id))) {
    throw new BookingError('Esse horário já está ocupado.', 'slot-taken');
  }

  const ref = doc(collection(db, 'events'));
  const batch = writeBatch(db);
  batch.set(ref, {
    date,
    startTime,
    endTime,
    title,
    notes: notes || '',
    lockIds,
    createdAt: serverTimestamp(),
  });
  for (const id of lockIds) {
    batch.set(doc(db, 'slotLocks', id), { date, appointmentId: `evento:${ref.id}`, createdAt: serverTimestamp() });
  }
  await batch.commit();
  return ref.id;
}

/** Exclui o evento e libera os horários que ele ocupava. */
export async function deleteManualEvent(event) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'events', event.id));
  for (const id of event.lockIds || []) batch.delete(doc(db, 'slotLocks', id));
  await batch.commit();
}
