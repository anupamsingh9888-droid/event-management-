import { Router } from 'express'
import {
  addFavorite,
  checkFavorite,
  getFavorites,
  removeFavorite,
} from '../controllers/favoriteController.js'
import { protect } from '../middleware/authMiddleware.js'

const router = Router()

router.use(protect)

router.get('/', getFavorites)
router.get('/check/:eventId', checkFavorite)
router.post('/:eventId', addFavorite)
router.delete('/:eventId', removeFavorite)

export default router
