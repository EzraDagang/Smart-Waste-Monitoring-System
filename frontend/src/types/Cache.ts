export interface Cache<T>{
    isLoading: boolean
    data: T
    sync(): void
    refetch(): void
}