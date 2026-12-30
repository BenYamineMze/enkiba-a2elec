// Projets Supabase, comme dans app/build.gradle.kts : dev en développement, prod au build.
// Les clés « publishable » sont publiques par conception (la sécurité est dans la base).
const PROJECTS = {
  dev: { url: 'https://kjggrqklyptngpfyuuon.supabase.co', key: 'sb_publishable__OvL970ysqZ_0qBlvtrrCg_hcH7uCe8' },
  prod: { url: 'https://brnlbtlhuamtvpwbwypm.supabase.co', key: 'sb_publishable_Q7w6vjWFs5S7Gm1_28FWlA_bwQroePU' },
}

// `vite build --mode staging` : version compilée mais branchée sur dev, pour les essais
export const supabase = import.meta.env.MODE === 'production' ? PROJECTS.prod : PROJECTS.dev
