import type { FastifyInstance } from 'fastify'
import { listInstances, type Instances } from '../gamedata.ts'

export const gamedataRoutes = ({ instances }: { instances: Instances }) => async (app: FastifyInstance) => {
  app.get('/api/instances', () => listInstances(instances))
}
