import { useState, useContext, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import api from '../api/axios';
import toast from 'react-hot-toast';
import PasswordField from '../components/PasswordField';
import { GoogleLogin } from '@react-oauth/google';

const Register = () => {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({ name: '', email: '', college: '', password: '' });
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useContext(AuthContext);
  const navigate = useNavigate();

  const location = useLocation();
  const [googleUser, setGoogleUser] = useState(null);

  useEffect(() => {
    if (location.state?.googleData) {
      setGoogleUser(location.state.googleData);
      setStep(3);
    }
  }, [location.state]);

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleGoogleSuccess = async (credentialResponse) => {
    setLoading(true);
    try {
      const res = await api.post('/auth/google-login', { idToken: credentialResponse.credential });
      login(res.data.token, res.data.user);
      toast.success('Welcome back!');
      navigate('/dashboard');
    } catch (err) {
      if (err.response?.status === 404 && err.response?.data?.isNewUser) {
        toast.success('Google authenticated! Please complete your profile.');
        setGoogleUser({
          email: err.response.data.email,
          name: err.response.data.name,
          idToken: credentialResponse.credential
        });
        setStep(3);
      } else {
        toast.error(err.response?.data?.msg || 'Google Sign-In failed');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!googleUser?.college || !googleUser?.password) {
      toast.error('All fields are required');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/google-register', {
        idToken: googleUser.idToken,
        college: googleUser.college,
        password: googleUser.password
      });
      login(res.data.token, res.data.user);
      toast.success('Account created successfully!');
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.msg || 'Failed to complete registration');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/auth/register', formData);
      toast.success('Verification OTP sent to your email!');
      setStep(2);
    } catch (err) {
      toast.error(err.response?.data?.msg || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post('/auth/verify-signup', { email: formData.email, otp });
      login(res.data.token, res.data.user);
      toast.success('Account verified successfully!');
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.msg || 'Invalid or expired OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col justify-center py-12 sm:px-6 lg:px-8 animate-bloom opacity-0">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">Create a new account</h2>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-emerald-50/80 py-8 px-4 shadow-sm sm:rounded-2xl border border-emerald-100 sm:px-10 backdrop-blur-sm">
          
          {step === 1 && (
            <form className="space-y-6 animate-fade-in-up" onSubmit={handleRequestOtp}>
              <div>
                <label className="block text-sm font-medium text-gray-700">Full Name</label>
                <div className="mt-1">
                  <input name="name" type="text" required value={formData.name} onChange={handleChange} className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">College / University</label>
                <div className="mt-1">
                  <input name="college" type="text" required value={formData.college} onChange={handleChange} className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Email address</label>
                <div className="mt-1">
                  <input name="email" type="email" required value={formData.email} onChange={handleChange} className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Password</label>
                <PasswordField 
                  name="password" 
                  value={formData.password} 
                  onChange={handleChange} 
                  required 
                  minLength="6" 
                />
              </div>

              <div>
                <button type="submit" disabled={loading} className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50">
                  {loading ? 'Sending OTP...' : 'Send Verification OTP'}
                </button>
              </div>
            </form>
          )}

          {step === 1 && (
            <>
              <div className="relative my-6 animate-fade-in-up">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-emerald-200"></div>
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-emerald-50 text-gray-500">Or continue with</span>
                </div>
              </div>

              <div className="flex justify-center animate-fade-in-up">
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={() => toast.error('Google Sign-Up failed')}
                  theme="outline"
                  size="large"
                  text="signup_with"
                  shape="rectangular"
                  width="100%"
                />
              </div>
            </>
          )}

          {step === 2 && (
            <form className="space-y-6 animate-fade-in-up" onSubmit={handleVerifyOtp}>
              <div>
                <label className="block text-sm font-medium text-gray-700">Enter 6-digit Verification OTP</label>
                <div className="mt-1">
                  <input type="text" required value={otp} onChange={(e) => setOtp(e.target.value)} className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-green-500 focus:border-green-500 tracking-widest text-center text-lg" maxLength="6" />
                </div>
                <p className="mt-2 text-xs text-gray-500 text-center">Check your email ({formData.email})</p>
              </div>
              <button type="submit" disabled={loading} className="w-full py-2.5 px-4 rounded-lg text-white bg-green-600 hover:bg-green-700 disabled:opacity-50">
                {loading ? 'Verifying...' : 'Verify & Create Account'}
              </button>
            </form>
          )}

          {step === 3 && googleUser && (
            <form className="space-y-6 animate-fade-in-up" onSubmit={handleGoogleRegisterSubmit}>
              <div className="bg-emerald-100/50 p-4 rounded-xl border border-emerald-200 mb-4">
                <p className="text-sm font-semibold text-emerald-800">Signing up as:</p>
                <p className="text-sm text-gray-700 mt-1 font-medium">{googleUser.name}</p>
                <p className="text-xs text-gray-500 font-medium">{googleUser.email}</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">College / University</label>
                <div className="mt-1">
                  <input
                    type="text"
                    required
                    value={googleUser.college || ''}
                    onChange={(e) => setGoogleUser({ ...googleUser, college: e.target.value })}
                    className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
                    placeholder="Enter your college"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Password</label>
                <PasswordField
                  value={googleUser.password || ''}
                  onChange={(e) => setGoogleUser({ ...googleUser, password: e.target.value })}
                  required
                  minLength="6"
                  placeholder="Create a password"
                />
              </div>

              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setGoogleUser(null);
                    setStep(1);
                  }}
                  className="w-1/3 py-2.5 px-4 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-2/3 flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50"
                >
                  {loading ? 'Completing registration...' : 'Complete Profile'}
                </button>
              </div>
            </form>
          )}

          {step !== 3 && (
            <div className="mt-6 text-center">
              <p className="text-sm text-gray-600">
                Already have an account?{' '}
                <Link to="/login" className="font-medium text-green-600 hover:text-green-500 font-semibold">
                  Sign in
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Register;
