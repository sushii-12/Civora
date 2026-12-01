import { api, getRecords, UnexpectedApiResponse } from './client'
import type {
  CollectionPoint, CollectionRequest, NearbyPoint, PointInput, PointPatch, Report, ReportInput,
  ReportPatch, Token, User, WasteDeposit, WorkerAssignment, WorkerTask,
} from './types'

export const signIn = (email: string, password: string, signal?: AbortSignal) =>
  api.post<Token>('/auth/login', { email, password }, { signal }).then(({ data }) => {
    if (typeof data.access_token !== 'string' || !data.access_token || data.token_type !== 'bearer') {
      throw new UnexpectedApiResponse()
    }
    return data
  })
export const registerCitizen = (body: { full_name: string; email: string; password: string }, signal?: AbortSignal) =>
  api.post<User>('/auth/register', body, { signal }).then(({ data }) => data)
export const getProfile = (signal?: AbortSignal, accessToken?: string) =>
  api.get<User>('/auth/me', {
    signal,
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
  }).then(({ data }) => {
    if (!['citizen', 'worker', 'admin'].includes(data.role) || typeof data.is_active !== 'boolean' ||
        typeof data.full_name !== 'string' || typeof data.email !== 'string' || !Number.isSafeInteger(data.id)) {
      throw new UnexpectedApiResponse()
    }
    return data
  })

const points = '/collection-points/'
const deposits = '/waste-deposits/'
const requests = '/collection-requests/'
const assignments = '/worker-assignments/'
const reports = '/dumping-reports/'

export const listPoints = (signal?: AbortSignal) =>
  getRecords<CollectionPoint>(points, { signal })
export const getPoint = (id: number, signal?: AbortSignal) =>
  api.get<CollectionPoint>(points + id, { signal }).then(({ data }) => data)
export const createPoint = (body: PointInput) =>
  api.post<CollectionPoint>(points, body).then(({ data }) => data)
export const updatePoint = (id: number, body: PointPatch) =>
  api.patch<CollectionPoint>(points + id, body).then(({ data }) => data)

export const listDeposits = (signal?: AbortSignal) =>
  getRecords<WasteDeposit>(deposits, { signal })

export const listRequests = (signal?: AbortSignal) =>
  getRecords<CollectionRequest>(requests, { signal })
export const getRequest = (id: number, signal?: AbortSignal) =>
  api.get<CollectionRequest>(requests + id, { signal }).then(({ data }) => data)
export const createRequest = (body: { collection_point_id: number; notes: string | null }) =>
  api.post<CollectionRequest>(requests, body).then(({ data }) => data)
export const updateRequestNotes = (id: number, notes: string | null) =>
  api.patch<CollectionRequest>(requests + id, { notes }).then(({ data }) => data)

export const listAssignments = (signal?: AbortSignal) =>
  getRecords<WorkerAssignment>(assignments, { signal })
export const createAssignment = (body: { collection_request_id: number; worker_id: number }) =>
  api.post<WorkerAssignment>(assignments, body).then(({ data }) => data)

export const listReports = (signal?: AbortSignal) =>
  getRecords<Report>(reports, { signal })
export const getReport = (id: number, signal?: AbortSignal) =>
  api.get<Report>(reports + id, { signal }).then(({ data }) => data)
export const updateReport = (id: number, body: ReportPatch) =>
  api.patch<Report>(reports + id, body).then(({ data }) => data)

export const nearbyPoints = (latitude: number, longitude: number, signal?: AbortSignal) =>
  getRecords<NearbyPoint>(points + 'nearby', { params: { latitude, longitude }, signal })
export const verifyPointCode = (code: string, signal?: AbortSignal) =>
  api.post<CollectionPoint>(points + 'verify-qr', { code }, { signal }).then(({ data }) => data)
export const pointQrImage = (id: number, signal?: AbortSignal) =>
  api.get<Blob>(points + id + '/qr', { responseType: 'blob', signal }).then(({ data }) => data)

export const listMyReports = (signal?: AbortSignal) =>
  getRecords<Report>(reports + 'my', { signal })
export const createReport = (body: ReportInput) =>
  api.post<Report>(reports, body).then(({ data }) => data)

export const listMyAssignments = (signal?: AbortSignal) =>
  getRecords<WorkerTask>(assignments + 'my', { signal })
export const updateTask = (id: number, action: 'start' | 'complete') =>
  api.patch<WorkerTask>(assignments + id + '/' + action).then(({ data }) => data)
