
import axios from 'axios';

let csrfToken = null;
let csrfTokenPromise = null;

const getCsrfToken = async () => {
    if (csrfToken) {
        return csrfToken;
    }

    if (!csrfTokenPromise) {
        csrfTokenPromise = axios
            .get('/api/v1/csrf-token')
            .then((response) => {
                csrfToken = response.data.csrfToken;
                return csrfToken;
            })
            .catch((error) => {
                csrfTokenPromise = null;
                throw error;
            });
    }

    return csrfTokenPromise;
};

axios.interceptors.request.use(
    async (config) => {
        const method = (config.method || 'get').toLowerCase();

        const protectedMethods = [
            'post',
            'put',
            'patch',
            'delete',
        ];

        if (protectedMethods.includes(method)) {
            const token = await getCsrfToken();

            config.headers = config.headers || {};
            config.headers['x-csrf-token'] = token;
        }

        return config;
    },
    (error) => Promise.reject(error)
);

export default axios;
