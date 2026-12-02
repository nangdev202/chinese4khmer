export type AuthPayload = {
  userId: string
}

export type PublicUser = {
  id: string
  name: string
  email: string
  phone?: string
  street?: string
  city?: string
  postalCode?: string
  country?: string
  isAdmin: boolean
}
