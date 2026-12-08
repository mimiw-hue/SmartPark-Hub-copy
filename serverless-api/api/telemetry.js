
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

export default async function handler(req, res) {

    if (req.method === 'POST') {

        const { sensor, temp, hum } = req.body;

        const { data, error } = await supabase
            .from('telemetry_logs')
            .insert([{
                sensor_name: sensor,
                temperature: temp,
                humidity: hum
            }])
            .select();

        if (error) {
            return res.status(500).json({
                error: error.message
            });
        }

        return res.status(201).json({
            status: 'Success',
            inserted: data
        });

    } else if (req.method === 'GET') {

        const { data, error } = await supabase
            .from('telemetry_logs')
            .select('*')
            .order('recorded_at', {
                ascending: false
            })
            .limit(10);

        if (error) {
            return res.status(500).json({
                error: error.message
            });
        }

        return res.status(200).json({
            status: 'OK',
            records: data
        });
    }

    return res.status(405).json({
        message: 'Method Not Allowed'
    });
}
