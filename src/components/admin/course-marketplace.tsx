import React, { useEffect, useMemo, useState } from 'react'
import NextImage from 'next/image'
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Divider, MenuItem, Stack, TextField, Typography, FormControlLabel, Checkbox } from '@mui/material'
import AddPhotoAlternateRounded from '@mui/icons-material/AddPhotoAlternateRounded'
import EditRounded from '@mui/icons-material/EditRounded'
import SchoolRounded from '@mui/icons-material/SchoolRounded'

type Listing = {
  id?: string; title: string; slug: string; description: string; durationDays: 1 | 3; isActive: boolean; publicationState: 'DRAFT' | 'PUBLISHED'
  availableOnline: boolean; availablePhysical: boolean
  thumbnailPath: string | null; category: string; level: string; targetAudience: string; priceNpr: number | null; compareAtPriceNpr: number | null; onlineClassUrl: string
  paymentQrPath: string | null; paymentQrUrl?: string | null; termsAndConditions: string
  learningOutcomes: string[]; includes: string[]; prerequisites: string; thumbnailUrl?: string | null
}
type CourseRow = Record<string, any>
const emptyListing = (): Listing => ({ title: '', slug: '', description: '', durationDays: 1, isActive: true, publicationState: 'DRAFT', availableOnline: true, availablePhysical: true, thumbnailPath: null, category: 'AI & Technology', level: 'Beginner', targetAudience: 'Students', priceNpr: null, compareAtPriceNpr: null, onlineClassUrl: '', paymentQrPath: null, termsAndConditions: '', learningOutcomes: [], includes: [], prerequisites: '' })
const slugify = (value: string): string => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 180)
const lines = (value: string): string[] => value.split('\n').map(item => item.trim()).filter(Boolean)
const toListing = (course: CourseRow): Listing => ({ id: course.id, title: course.title || '', slug: course.slug || '', description: course.description || '', durationDays: course.duration_days === 3 ? 3 : 1, isActive: Boolean(course.is_active), publicationState: course.publication_state || 'DRAFT', availableOnline: course.available_online !== false, availablePhysical: course.available_physical !== false, thumbnailPath: course.thumbnail_path || null, thumbnailUrl: course.thumbnail_url || null, category: course.category || 'AI & Technology', level: course.level || 'Beginner', targetAudience: course.target_audience || 'Students', priceNpr: course.price_npr == null ? null : Number(course.price_npr), compareAtPriceNpr: course.compare_at_price_npr == null ? null : Number(course.compare_at_price_npr), onlineClassUrl: course.online_class_url || '', paymentQrPath: course.payment_qr_path || null, paymentQrUrl: course.payment_qr_url || null, termsAndConditions: course.online_terms || '', learningOutcomes: Array.isArray(course.learning_outcomes) ? course.learning_outcomes : [], includes: Array.isArray(course.includes) ? course.includes : [], prerequisites: course.prerequisites || '' })

const optimizeThumbnail = (file: File): Promise<Blob> => new Promise((resolve, reject) => {
  const objectUrl = URL.createObjectURL(file)
  const image = new window.Image()
  image.onload = () => {
    const scale = Math.min(1, 1600 / image.naturalWidth, 1200 / image.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) { URL.revokeObjectURL(objectUrl); reject(new Error('Image optimization is unavailable.')); return }
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(blob => {
      URL.revokeObjectURL(objectUrl)
      if (blob) resolve(blob)
      else reject(new Error('The thumbnail could not be optimized.'))
    }, 'image/webp', .82)
  }
  image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('The selected image could not be opened.')) }
  image.src = objectUrl
})

export default function CourseMarketplaceAdmin({ onManageCourse, deliveryMode }: { onManageCourse: (id: string) => void; deliveryMode?: 'ONLINE' | 'PHYSICAL' }): JSX.Element {
  const [courses, setCourses] = useState<CourseRow[]>([])
  const [listing, setListing] = useState<Listing | null>(null)
  const [slugEdited, setSlugEdited] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = async (): Promise<void> => {
    setLoading(true)
    try { const response = await fetch('/api/admin/courses'); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Course listings could not be loaded.'); setCourses(data.courses || []) }
    catch (err) { setError(err instanceof Error ? err.message : 'Course listings could not be loaded.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])
  const beginEdit = (course: CourseRow): void => { setListing(toListing(course)); setSlugEdited(true); setError(''); setNotice('') }
  const update = (values: Partial<Listing>): void => setListing(current => current ? { ...current, ...values } : current)
  const uploadThumbnail = async (file?: File): Promise<void> => {
    if (!file || !listing) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) { setError('Choose a JPG, PNG, or WebP image under 10 MB.'); return }
    setBusy(true); setError('')
    try {
      const optimized = await optimizeThumbnail(file)
      const response = await fetch('/api/admin/courses/thumbnail-upload', { method: 'POST', headers: { 'Content-Type': optimized.type || 'image/webp' }, body: optimized })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Thumbnail could not be uploaded.')
      update({ thumbnailPath: result.path, thumbnailUrl: result.url })
    } catch (err) { setError(err instanceof Error ? err.message : 'Thumbnail could not be uploaded.') }
    finally { setBusy(false) }
  }
  const uploadPaymentQr = async (file?: File): Promise<void> => {
    if (!file || !listing) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) { setError('Choose a JPG, PNG, or WebP QR image under 10 MB.'); return }
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/admin/courses/thumbnail-upload', { method: 'POST', headers: { 'Content-Type': file.type }, body: file })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Payment QR could not be uploaded.')
      update({ paymentQrPath: result.path, paymentQrUrl: result.url })
    } catch (err) { setError(err instanceof Error ? err.message : 'Payment QR could not be uploaded.') }
    finally { setBusy(false) }
  }
  const save = async (): Promise<void> => {
    if (!listing) return
    if (!listing.title.trim() || !listing.slug.trim() || !listing.description.trim()) { setError('Add a title, URL slug, and short description.'); return }
    if (listing.availableOnline && listing.publicationState === 'PUBLISHED' && (!listing.priceNpr || !listing.paymentQrPath || !listing.onlineClassUrl.trim() || !listing.termsAndConditions.trim())) { setError('To publish online enrollment, add the price, payment QR, online class link, and terms.'); return }
    setBusy(true); setError(''); setNotice('')
    if (!listing.availableOnline && !listing.availablePhysical) { setError('Choose at least one course format.'); setBusy(false); return }
    const payload = { id: listing.id, title: listing.title.trim(), slug: listing.slug, description: listing.description.trim(), durationDays: listing.durationDays, isActive: listing.isActive, publicationState: listing.publicationState, availableOnline: listing.availableOnline, availablePhysical: listing.availablePhysical, thumbnailPath: listing.thumbnailPath, category: listing.category, level: listing.level, targetAudience: listing.targetAudience, priceNpr: listing.priceNpr, compareAtPriceNpr: listing.compareAtPriceNpr, onlineClassUrl: listing.onlineClassUrl.trim() || null, paymentQrPath: listing.paymentQrPath, termsAndConditions: listing.termsAndConditions, learningOutcomes: listing.learningOutcomes, includes: listing.includes, prerequisites: listing.prerequisites }
    try {
      const response = await fetch('/api/admin/courses', { method: listing.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Course listing could not be saved.')
      setListing(null); setSlugEdited(false); setNotice('Course listing saved.'); await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Course listing could not be saved.') }
    finally { setBusy(false) }
  }
  const outcomeText = useMemo(() => listing?.learningOutcomes.join('\n') || '', [listing])
  const includesText = useMemo(() => listing?.includes.join('\n') || '', [listing])

  const visibleCourses = courses.filter(course => !deliveryMode || (deliveryMode === 'ONLINE' ? course.available_online !== false : course.available_physical !== false))
  return <Box>
    <Box sx={{ p: { xs: 2.5, md: 3 }, mb: 2.5, borderRadius: 4, color: 'white', background: 'linear-gradient(125deg,#172840 0%,#294964 62%,#527c80 100%)', position: 'relative', overflow: 'hidden' }}>
      <Box sx={{ position: 'absolute', width: 210, height: 210, borderRadius: '50%', right: -60, top: -120, bgcolor: 'rgba(255,255,255,.08)' }} />
      <Typography variant="overline" sx={{ color: '#E8CBA7', letterSpacing: 2 }}>{deliveryMode === 'PHYSICAL' ? 'PHYSICAL COURSES' : 'ONLINE COURSES'}</Typography>
      <Typography variant="h5" sx={{ fontWeight: 700, letterSpacing: '-.025em' }}>Manage course details and learning content.</Typography>
      <Typography sx={{ opacity: .78, mt: .5 }}>Build clear listings with outcomes, pricing, and a strong course image.</Typography>
      {!listing && <Button onClick={() => { setListing({ ...emptyListing(), availableOnline: deliveryMode !== 'PHYSICAL', availablePhysical: deliveryMode !== 'ONLINE' }); setSlugEdited(false); setError(''); setNotice('') }} variant="contained" color="secondary" startIcon={<AddPhotoAlternateRounded />} sx={{ mt: 2 }}>Add a course</Button>}
    </Box>
    {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}
    {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
    {listing && <Card elevation={0} sx={{ mb: 3, border: '1px solid #E8DDCB', borderRadius: 4 }}><CardContent sx={{ p: { xs: 2, md: 3 } }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}><Box><Typography variant="h6" fontWeight={700}>{listing.id ? 'Edit course listing' : 'New course listing'}</Typography><Typography variant="body2" color="text.secondary">Required details are marked in each field.</Typography></Box><Button onClick={() => setListing(null)}>Cancel</Button></Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.4fr) minmax(250px, .8fr)' }, gap: 2 }}>
        <Stack spacing={1.5}>
          <Box sx={{ p: 1.5, border: '1px solid #E8DDCB', borderRadius: 2.5 }}><Typography fontWeight={700} sx={{ mb: .5 }}>Course formats</Typography><FormControlLabel control={<Checkbox checked={listing.availableOnline} onChange={e => update({ availableOnline: e.target.checked })} />} label="Online course" /><FormControlLabel control={<Checkbox checked={listing.availablePhysical} onChange={e => update({ availablePhysical: e.target.checked })} />} label="Physical class" /><Typography variant="caption" display="block" color="text.secondary">Physical access is granted using workshop codes generated in the Live Classes section.</Typography></Box>
          <TextField label="Course title" required value={listing.title} onChange={e => { const title = e.target.value; update({ title, ...(!slugEdited && !listing.id ? { slug: slugify(title) } : {}) }) }} />
          <TextField label="URL slug" required value={listing.slug} onChange={e => { setSlugEdited(true); update({ slug: slugify(e.target.value) }) }} helperText="Used in course links; lowercase letters, numbers, and hyphens." />
          <TextField label="Short description" required multiline minRows={3} value={listing.description} onChange={e => update({ description: e.target.value })} inputProps={{ maxLength: 10000 }} />
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3,1fr)' }, gap: 1.5 }}>
            <TextField select label="Length" value={listing.durationDays} onChange={e => update({ durationDays: Number(e.target.value) as 1 | 3 })}><MenuItem value={1}>1 day</MenuItem><MenuItem value={3}>3 days</MenuItem></TextField>
            <TextField label="Category" value={listing.category} onChange={e => update({ category: e.target.value })} />
            <TextField select label="Level" value={listing.level} onChange={e => update({ level: e.target.value })}>{['Beginner', 'All levels', 'Intermediate', 'Advanced'].map(level => <MenuItem key={level} value={level}>{level}</MenuItem>)}</TextField>
          </Box>
          <TextField label="Who it’s for" value={listing.targetAudience} onChange={e => update({ targetAudience: e.target.value })} />
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
            <TextField type="number" label="Price (NPR)" value={listing.priceNpr ?? ''} onChange={e => update({ priceNpr: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} helperText="Leave blank to show ‘Contact for price’." inputProps={{ min: 0, step: 1 }} />
            <TextField type="number" label="Original price (optional)" value={listing.compareAtPriceNpr ?? ''} onChange={e => update({ compareAtPriceNpr: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} inputProps={{ min: 0, step: 1 }} />
          </Box>
          <TextField label="Learning outcomes" multiline minRows={4} value={outcomeText} onChange={e => update({ learningOutcomes: lines(e.target.value) })} helperText="One outcome per line. Use specific, student-focused skills." />
          <TextField label="What’s included" multiline minRows={3} value={includesText} onChange={e => update({ includes: lines(e.target.value) })} helperText="One item per line, such as guided projects or a certificate." />
          <TextField label="Prerequisites" value={listing.prerequisites} onChange={e => update({ prerequisites: e.target.value })} />
          {listing.availableOnline && <><TextField label="Online class link" type="url" value={listing.onlineClassUrl} onChange={e => update({ onlineClassUrl: e.target.value })} helperText="Approved online students will see this link in their course profile." /><TextField label="Online course terms and conditions" multiline minRows={4} value={listing.termsAndConditions} onChange={e => update({ termsAndConditions: e.target.value })} helperText="Students must accept these terms before they can request course access." /></>}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField select label="Visibility" value={listing.publicationState} onChange={e => update({ publicationState: e.target.value as Listing['publicationState'] })} sx={{ minWidth: 160 }}><MenuItem value="DRAFT">Draft</MenuItem><MenuItem value="PUBLISHED">Published</MenuItem></TextField>
            <TextField select label="Availability" value={listing.isActive ? 'active' : 'inactive'} onChange={e => update({ isActive: e.target.value === 'active' })} sx={{ minWidth: 160 }}><MenuItem value="active">Available</MenuItem><MenuItem value="inactive">Unavailable</MenuItem></TextField>
          </Stack>
        </Stack>
        <Box>
          <Typography fontWeight={700} sx={{ mb: 1 }}>Course thumbnail</Typography>
          <Button component="label" variant="outlined" sx={{ position: 'relative', width: '100%', minHeight: 190, borderStyle: 'dashed', borderRadius: 3, overflow: 'hidden', display: 'grid', placeItems: 'center', p: 0, color: 'text.primary' }}>
            {listing.thumbnailUrl ? <NextImage src={listing.thumbnailUrl} alt="Course thumbnail preview" layout="fill" quality={75} sizes="(max-width: 600px) 100vw, 600px" style={{ objectFit: 'cover' }} /> : <Stack alignItems="center" spacing={1} sx={{ p: 3 }}><AddPhotoAlternateRounded color="action" /><Typography fontWeight={600}>Choose thumbnail</Typography><Typography variant="caption" color="text.secondary">JPG, PNG, or WebP · up to 10 MB</Typography></Stack>}
            <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { void uploadThumbnail(e.target.files?.[0]); e.currentTarget.value = '' }} />
          </Button>
          <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 1 }}>Use a landscape image; it will be cropped to fit course cards.</Typography>
          {listing.thumbnailPath && <Button size="small" color="error" onClick={() => update({ thumbnailPath: null, thumbnailUrl: null })} sx={{ mt: .5 }}>Remove thumbnail</Button>}
          {listing.availableOnline && <><Typography fontWeight={700} sx={{ mt: 3, mb: 1 }}>Payment QR code</Typography>
          <Button component="label" variant="outlined" sx={{ width: '100%', minHeight: 150, borderStyle: 'dashed', borderRadius: 3, overflow: 'hidden', display: 'grid', placeItems: 'center', p: 0, color: 'text.primary' }}>
            {listing.paymentQrUrl ? <Box component="img" src={listing.paymentQrUrl} alt="Payment QR preview" sx={{ width: '100%', height: 150, objectFit: 'contain', bgcolor: 'white' }} /> : <Stack alignItems="center" spacing={1} sx={{ p: 3 }}><AddPhotoAlternateRounded color="action" /><Typography fontWeight={600}>Upload payment QR</Typography><Typography variant="caption" color="text.secondary">JPG, PNG, or WebP · up to 10 MB</Typography></Stack>}
            <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { void uploadPaymentQr(e.target.files?.[0]); e.currentTarget.value = '' }} />
          </Button>
          {listing.paymentQrPath && <Button size="small" color="error" onClick={() => update({ paymentQrPath: null, paymentQrUrl: null })} sx={{ mt: .5 }}>Remove payment QR</Button>}</>}
          <Divider sx={{ my: 2 }} />
          <Chip icon={<SchoolRounded />} label={`${listing.durationDays}-day · ${listing.level}`} />
          <Typography variant="h6" sx={{ mt: 1.5, fontWeight: 700 }}>{listing.title || 'Your course title'}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{listing.description || 'Your short course description will appear here.'}</Typography>
          <Typography sx={{ mt: 1.5, fontWeight: 700, color: 'primary.main' }}>{listing.priceNpr == null ? 'Contact for price' : `NPR ${listing.priceNpr.toLocaleString('en-NP')}`}</Typography>
        </Box>
      </Box>
      <Divider sx={{ my: 2 }} />
      <Stack direction="row" justifyContent="flex-end" spacing={1}><Button onClick={() => setListing(null)}>Cancel</Button><Button variant="contained" onClick={() => void save()} disabled={busy} startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}>{busy ? 'Saving…' : listing.id ? 'Save listing' : 'Create listing'}</Button></Stack>
    </CardContent></Card>}
    {loading ? <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress /></Box> : <Stack spacing={1.5}>{visibleCourses.map(course => <Card key={course.id} elevation={0} sx={{ border: '1px solid #E8DDCB', borderRadius: 3 }}><CardContent sx={{ display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2, flexDirection: { xs: 'column', sm: 'row' } }}>
      {course.thumbnail_url ? <Box sx={{ position: 'relative', width: { xs: '100%', sm: 116 }, height: 76, flexShrink: 0, borderRadius: 2, overflow: 'hidden', bgcolor: '#F1EADF' }}><NextImage src={course.thumbnail_url} alt="" layout="fill" sizes="116px" quality={65} style={{ objectFit: 'cover' }} /></Box> : <Box sx={{ width: { xs: '100%', sm: 116 }, height: 76, borderRadius: 2, bgcolor: '#F1EADF', display: 'grid', placeItems: 'center', color: 'text.secondary' }}><SchoolRounded /></Box>}
      <Box sx={{ flex: 1, minWidth: 0 }}><Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center"><Typography fontWeight={700}>{course.title}</Typography><Chip size="small" label={course.publication_state} color={course.publication_state === 'PUBLISHED' ? 'success' : 'default'} /><Chip size="small" variant="outlined" label={course.is_active ? 'Available' : 'Unavailable'} /></Stack><Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{course.duration_days}-day · {course.category || 'AI & Technology'} · {course.price_npr == null ? 'Contact for price' : `NPR ${Number(course.price_npr).toLocaleString('en-NP')}`}</Typography><Stack direction="row" spacing={.75} sx={{ mt: .75 }}>{course.available_online !== false && <Chip size="small" color="primary" variant="outlined" label="Online" />}{course.available_physical !== false && <Chip size="small" color="secondary" variant="outlined" label="Physical" />}</Stack><Typography variant="body2" color="text.secondary" noWrap>{course.description}</Typography></Box>
      <Stack direction={{ xs: 'row', sm: 'column' }} spacing={1}><Button size="small" startIcon={<EditRounded />} onClick={() => beginEdit(course)}>Course details &amp; thumbnail</Button><Button size="small" variant="outlined" onClick={() => onManageCourse(course.id)}>Learning content</Button></Stack>
    </CardContent></Card>)}</Stack>}
  </Box>
}
