import { fieldsOf } from '@atom-forge/expose';
import type { ActorUser } from '#server/application/modules/user/types';

const userFields = fieldsOf<ActorUser>();

/**
 * Everything that goes from the server to the client passes through here: `expose(row, views.user.me)`.
 * Decide who may get the data in the module first; a view only says what goes out.
 */
export const views = {
	user: {
		me: (u: ActorUser) => ({ ...userFields('id', 'name', 'email')(u), isAdmin: u.roles.includes('admin') })
	}
};
