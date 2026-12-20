import {initializeApp} from 'firebase/app';
import {getAuth, GoogleAuthProvider} from 'firebase/auth';
import {doc, getDocFromServer, getFirestore} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export interface TranslatedAuthError {
  message: string;
  isOperationNotAllowed?: boolean;
}

export function translateAuthError(error: unknown): TranslatedAuthError {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code: unknown}).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return {message: 'O endereço de e-mail informado não é válido.'};
    case 'auth/user-disabled':
      return {message: 'Esta conta foi desativada. Entre em contato com o suporte.'};
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return {message: 'E-mail ou senha incorretos. Confira seus dados e tente novamente.'};
    case 'auth/email-already-in-use':
      return {message: 'Já existe uma conta cadastrada com este e-mail. Tente entrar.'};
    case 'auth/weak-password':
      return {message: 'A senha escolhida é muito fraca. Use ao menos 6 caracteres.'};
    case 'auth/too-many-requests':
      return {message: 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.'};
    case 'auth/network-request-failed':
      return {message: 'Falha de conexão. Verifique sua internet e tente novamente.'};
    case 'auth/popup-closed-by-user':
      return {message: 'A janela de login com Google foi fechada antes de concluir.'};
    case 'auth/cancelled-popup-request':
      return {message: 'Outra solicitação de login já está em andamento.'};
    case 'auth/popup-blocked':
      return {message: 'O navegador bloqueou a janela do Google. Permita pop-ups para este site.'};
    case 'auth/operation-not-allowed':
      return {
        message:
          'O login por e-mail e senha ainda não está ativado neste projeto Firebase. Você pode entrar agora com o Google ou ativar E-mail/Senha no Console do Firebase.',
        isOperationNotAllowed: true,
      };
    case 'auth/requires-recent-login':
      return {message: 'Por segurança, entre novamente para concluir esta ação.'};
    default:
      return {message: 'Não foi possível concluir a autenticação. Tente novamente.'};
  }
}
