import { ApiError } from '../utils/ApiResponse.js'

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'))
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          `Access denied. This action requires one of the following roles: ${allowedRoles.join(', ')}.`
        )
      )
    }
    return next()
  }
}

export const requireUser = authorizeRoles('user', 'organizer', 'admin')
export const requireOrganizer = authorizeRoles('organizer', 'admin')
export const requireAdmin = authorizeRoles('admin')
